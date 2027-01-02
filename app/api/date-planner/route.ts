import { NextResponse } from 'next/server'
import { checkRateLimit, requireAuthenticatedUser } from '@/infrastructure/api/authGuard'
import { getCourseQuota } from '@/infrastructure/api/courseQuota'
import {
  isCalendarDate,
  readJsonObject,
  throwQuotaUnavailable,
  toErrorResponse,
} from '@/infrastructure/api/routeHelpers'
import { runDatePlannerHarness } from '@/infrastructure/ai/datePlannerHarness'
import { PlannerError } from '@/infrastructure/ai/plannerError'
import { assertPlannerConfigured } from '@/infrastructure/ai/plannerModel'
import {
  DAILY_COURSE_LIMIT,
  parseCourseAnswers,
  SWAPS_PER_RECOMMENDATION,
} from '@/domain/course/entities/CourseAnswers'
import type { Recommendation } from '@/domain/course/entities/DateCourse'
import { getFreeRanges, MinuteRange } from '@/domain/course/utils/freeTime'

interface IncomingSchedule {
  id?: unknown
  start_datetime?: unknown
  startDatetime?: unknown
  end_datetime?: unknown
  endDatetime?: unknown
  location_data?: { name?: unknown } | null
  locationData?: { name?: unknown } | null
  title?: unknown
}

interface IncomingWishlist {
  id?: unknown
  title?: unknown
  name?: unknown
}

const MAX_SCHEDULES = 50
const MAX_WISHLISTS = 30
const MAX_TEXT_LENGTH = 120
const RATE_LIMIT = { limit: 5, windowMs: 60_000 }
const MINUTE_MS = 60_000
const DAY_MINUTES = 24 * 60

function truncate(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return ''
  return value.trim().slice(0, maxLen)
}

export async function POST(req: Request) {
  const auth = await requireAuthenticatedUser(req)
  if (auth.errorResponse) return auth.errorResponse

  const rate = checkRateLimit(`date-planner:${auth.user.id}`, RATE_LIMIT)
  if (!rate.allowed) return rate.errorResponse

  const { body, errorResponse } = await readJsonObject(req)
  if (errorResponse) return errorResponse

  const targetDate = typeof body.targetDate === 'string' ? body.targetDate.trim() : ''
  if (!isCalendarDate(targetDate)) {
    return NextResponse.json(
      { error: 'targetDate는 유효한 YYYY-MM-DD 날짜여야 합니다.' },
      { status: 400 }
    )
  }

  if (body.timezoneOffset !== undefined && typeof body.timezoneOffset !== 'number') {
    return NextResponse.json({ error: 'timezoneOffset 값이 올바르지 않습니다.' }, { status: 400 })
  }
  const timezoneOffset = body.timezoneOffset === undefined ? 0 : body.timezoneOffset
  if (!Number.isFinite(timezoneOffset) || timezoneOffset < -840 || timezoneOffset > 840) {
    return NextResponse.json({ error: 'timezoneOffset 값이 올바르지 않습니다.' }, { status: 400 })
  }

  const rawSchedules = body.schedules === undefined ? [] : body.schedules
  const rawWishlists = body.wishlists === undefined ? [] : body.wishlists

  if (!Array.isArray(rawSchedules) || rawSchedules.length > MAX_SCHEDULES) {
    return NextResponse.json(
      { error: `schedules는 최대 ${MAX_SCHEDULES}개 이하의 배열이어야 합니다.` },
      { status: 400 }
    )
  }

  if (!Array.isArray(rawWishlists) || rawWishlists.length > MAX_WISHLISTS) {
    return NextResponse.json(
      { error: `wishlists는 최대 ${MAX_WISHLISTS}개 이하의 배열이어야 합니다.` },
      { status: 400 }
    )
  }

  const answers = parseCourseAnswers(body.answers)
  if (!answers) {
    return NextResponse.json({ error: '질문의 답이 올바르지 않습니다.' }, { status: 400 })
  }

  const dayStart = Date.parse(`${targetDate}T00:00:00Z`) + timezoneOffset * MINUTE_MS
  const toDayMinute = (time: number) =>
    Math.min(DAY_MINUTES, Math.max(0, Math.round((time - dayStart) / MINUTE_MS)))

  const busy: MinuteRange[] = []
  const scheduleHints: string[] = []
  for (const s of rawSchedules as (IncomingSchedule | null)[]) {
    const start = toDayMinute(Date.parse(String(s?.start_datetime ?? s?.startDatetime ?? '')))
    const end = toDayMinute(Date.parse(String(s?.end_datetime ?? s?.endDatetime ?? '')))
    if (Number.isNaN(start) || Number.isNaN(end)) continue
    // A schedule that fills the day (a trip, a holiday) says where they are, not that they are busy.
    if (end - start < DAY_MINUTES) busy.push({ start, end })
    const hint = [
      truncate(s?.title, MAX_TEXT_LENGTH),
      truncate(s?.location_data?.name ?? s?.locationData?.name, MAX_TEXT_LENGTH),
    ].filter(Boolean)
    if (hint.length > 0) scheduleHints.push(hint.join(' / '))
  }

  const savedPlaces = (rawWishlists as IncomingWishlist[])
    .map((w) => truncate(w?.title, MAX_TEXT_LENGTH) || truncate(w?.name, MAX_TEXT_LENGTH))
    .filter(Boolean)

  const freeRanges = getFreeRanges(answers.timeSlot, busy, toDayMinute(Date.now()))
  if (freeRanges.length === 0) {
    return NextResponse.json(
      { error: '그 시간에는 비어 있는 시간이 없어요. 날짜나 시간대를 바꿔 보세요.' },
      { status: 422 }
    )
  }

  try {
    assertPlannerConfigured()

    // From here on the request costs money, so it is counted even if no course comes out of it.
    const { day, left } = await getCourseQuota()
      .takeRecommendation(auth.token)
      .catch(throwQuotaUnavailable)
    if (left < 0) {
      throw new PlannerError(
        `오늘 추천 ${DAILY_COURSE_LIMIT}번을 모두 썼어요. 내일 다시 받을 수 있어요.`,
        429
      )
    }

    const recommendation: Recommendation = {
      id: { day, number: DAILY_COURSE_LIMIT - left },
      swapsLeft: SWAPS_PER_RECOMMENDATION,
      ...(await runDatePlannerHarness({
        targetDate,
        freeRanges,
        scheduleHints,
        savedPlaces,
        answers,
      })),
    }
    return NextResponse.json({ data: recommendation })
  } catch (error: unknown) {
    return toErrorResponse(error, 'DatePlanner API')
  }
}
