import { NextResponse } from 'next/server'
import { checkRateLimit, requireAuthenticatedUser } from '@/infrastructure/api/authGuard'
import { consumeCourseQuota } from '@/infrastructure/api/courseQuota'
import {
  assertPlannerConfigured,
  PlannerError,
  runDatePlannerHarness,
} from '@/infrastructure/ai/datePlannerHarness'
import { DAILY_COURSE_LIMIT, parseCourseAnswers } from '@/domain/course/entities/CourseAnswers'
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
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const RATE_LIMIT = { limit: 5, windowMs: 60_000 }
const MINUTE_MS = 60_000
const DAY_MINUTES = 24 * 60

function isValidCalendarDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return false
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(Date.UTC(year, month - 1, day))
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  )
}

function truncate(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return ''
  return value.trim().slice(0, maxLen)
}

export async function POST(req: Request) {
  const auth = await requireAuthenticatedUser(req)
  if (auth.errorResponse) return auth.errorResponse

  const rate = checkRateLimit(`date-planner:${auth.user.id}`, RATE_LIMIT)
  if (!rate.allowed) return rate.errorResponse

  let body: Record<string, unknown>
  try {
    const raw: unknown = await req.json()
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return NextResponse.json({ error: '잘못된 요청 본문입니다.' }, { status: 400 })
    }
    body = raw as Record<string, unknown>
  } catch {
    return NextResponse.json({ error: 'JSON 본문을 해석할 수 없습니다.' }, { status: 400 })
  }

  const targetDate = typeof body.targetDate === 'string' ? body.targetDate.trim() : ''
  if (!DATE_PATTERN.test(targetDate) || !isValidCalendarDate(targetDate)) {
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
    const remaining = await consumeCourseQuota(auth.token).catch((error: unknown) => {
      console.error('[DatePlanner API] Quota check failed:', error)
      throw new PlannerError('추천 횟수를 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.', 503)
    })
    if (remaining < 0) {
      throw new PlannerError(
        `오늘 추천 ${DAILY_COURSE_LIMIT}번을 모두 썼어요. 내일 다시 받을 수 있어요.`,
        429
      )
    }

    return NextResponse.json(
      await runDatePlannerHarness({ targetDate, freeRanges, scheduleHints, savedPlaces, answers })
    )
  } catch (error: unknown) {
    if (error instanceof PlannerError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode })
    }
    console.error('[DatePlanner API] Unexpected error:', error)
    return NextResponse.json({ error: '데이트 코스 생성 중 오류가 발생했습니다.' }, { status: 500 })
  }
}
