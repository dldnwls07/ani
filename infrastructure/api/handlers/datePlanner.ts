import {
  DAILY_COURSE_LIMIT,
  parseCourseAnswers,
  SWAPS_PER_RECOMMENDATION,
} from '@/domain/course/entities/CourseAnswers'
import type { Recommendation } from '@/domain/course/entities/DateCourse'
import { getFreeRanges, MinuteRange } from '@/domain/course/utils/freeTime'
import { isLocalDateString } from '@/domain/shared/localDate'
import { runDatePlannerHarness } from '@/infrastructure/ai/datePlannerHarness'
import { PlannerError } from '@/infrastructure/ai/plannerError'
import { assertPlannerConfigured, PlannerModel } from '@/infrastructure/ai/plannerModel'
import { CourseQuota, throwQuotaUnavailable } from '@/infrastructure/api/courseQuota'
import {
  badRequest,
  createHandler,
  GuardDeps,
  parsePreferredSource,
} from '@/infrastructure/api/createHandler'

const MAX_SCHEDULES = 50
const MAX_WISHLISTS = 30
const MAX_TEXT_LENGTH = 120
const MAX_TIMEZONE_OFFSET = 840
const MINUTE_MS = 60_000
const DAY_MINUTES = 24 * 60

export interface CourseDeps extends GuardDeps {
  readonly quota: CourseQuota
  readonly model: PlannerModel
}

const truncate = (value: unknown): string =>
  typeof value === 'string' ? value.trim().slice(0, MAX_TEXT_LENGTH) : ''

function parseList(raw: unknown, name: string, max: number): Record<string, unknown>[] {
  const list: unknown[] | null = raw === undefined ? [] : Array.isArray(raw) ? raw : null
  if (!list || list.length > max || !list.every((item) => item && typeof item === 'object')) {
    throw badRequest(`${name}는 최대 ${max}개 이하의 배열이어야 합니다.`)
  }
  return list as Record<string, unknown>[]
}

function parseTimezoneOffset(raw: unknown = 0): number {
  if (typeof raw !== 'number' || !(Math.abs(raw) <= MAX_TIMEZONE_OFFSET)) {
    throw badRequest('timezoneOffset 값이 올바르지 않습니다.')
  }
  return raw
}

/** When the couple is busy that day, and what the schedules say about where they are. */
function readSchedules(raw: unknown, toDayMinute: (time: number) => number) {
  const busy: MinuteRange[] = []
  const scheduleHints: string[] = []
  for (const schedule of parseList(raw, 'schedules', MAX_SCHEDULES)) {
    const startsAt = Date.parse(String(schedule.startDatetime))
    const endsAt = Date.parse(String(schedule.endDatetime))
    const title = truncate(schedule.title)
    // A course on top of a schedule that was left out without a word would be worse than none.
    if (Number.isNaN(startsAt) || Number.isNaN(endsAt)) {
      throw badRequest(`일정${title && ` "${title}"`}의 시간을 읽을 수 없습니다. 일정을 확인해 주세요.`)
    }

    // The calendar shows a schedule that ends before it starts as its start, so it counts as that.
    const range = { start: toDayMinute(startsAt), end: toDayMinute(Math.max(startsAt, endsAt)) }
    // A schedule that fills the day (a trip, a holiday) says where they are, not that they are busy.
    if (range.end - range.start < DAY_MINUTES) busy.push(range)
    const location = schedule.locationData as { name?: unknown } | null | undefined
    const hint = [title, truncate(location?.name)].filter(Boolean)
    if (hint.length > 0) scheduleHints.push(hint.join(' / '))
  }
  return { busy, scheduleHints }
}

const DAILY_LIMIT_EXCEEDED = `오늘 추천 ${DAILY_COURSE_LIMIT}번을 모두 썼어요. 내일 다시 받을 수 있어요.`

export const createDatePlannerHandler = ({ quota, model, ...guards }: CourseDeps) =>
  createHandler(guards, {
    name: 'date-planner',
    rateLimit: { limit: 5, windowMs: MINUTE_MS },
    singleFlight: true,
    async handle(body, token): Promise<Recommendation> {
      const { targetDate } = body
      if (!isLocalDateString(targetDate)) {
        throw badRequest('targetDate는 유효한 YYYY-MM-DD 날짜여야 합니다.')
      }
      const timezoneOffset = parseTimezoneOffset(body.timezoneOffset)
      const answers = parseCourseAnswers(body.answers)
      if (!answers) throw badRequest('질문의 답이 올바르지 않습니다.')
      const preferredSource = parsePreferredSource(body.preferredMap)

      const dayStart = Date.parse(`${targetDate}T00:00:00Z`) + timezoneOffset * MINUTE_MS
      const toDayMinute = (time: number) =>
        Math.min(DAY_MINUTES, Math.max(0, Math.round((time - dayStart) / MINUTE_MS)))
      const { busy, scheduleHints } = readSchedules(body.schedules, toDayMinute)
      const savedPlaces = parseList(body.wishlists, 'wishlists', MAX_WISHLISTS)
        .map(({ title }) => truncate(title))
        .filter(Boolean)

      const freeRanges = getFreeRanges(answers.timeSlot, busy, toDayMinute(Date.now()))
      if (freeRanges.length === 0) {
        throw new PlannerError(
          '그 시간에는 비어 있는 시간이 없어요. 날짜나 시간대를 바꿔 보세요.',
          422
        )
      }
      assertPlannerConfigured(model)

      // Check remaining quota before any paid call, and deduct only after valid courses are built.
      const leftBefore = await quota.getRecommendationLeft(token).catch(throwQuotaUnavailable)
      if (leftBefore <= 0) {
        throw new PlannerError(DAILY_LIMIT_EXCEEDED, 429)
      }
      const { courses } = await runDatePlannerHarness(model, {
        targetDate,
        freeRanges,
        scheduleHints,
        savedPlaces,
        answers,
        preferredSource,
      })
      const { day, left } = await quota.takeRecommendation(token).catch(throwQuotaUnavailable)
      if (left < 0) {
        throw new PlannerError(DAILY_LIMIT_EXCEEDED, 429)
      }
      return {
        id: { day, number: DAILY_COURSE_LIMIT - left },
        swapsLeft: SWAPS_PER_RECOMMENDATION,
        courses,
      }
    },
  })
