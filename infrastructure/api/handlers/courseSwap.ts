import {
  DAILY_COURSE_LIMIT,
  isOneOf,
  parseChoices,
  parseCourseAnswers,
  parseText,
} from '@/domain/course/entities/CourseAnswers'
import {
  DateCourseItem,
  MAX_SWAP_TEXT_LENGTH,
  PLACE_KINDS,
  RecommendationId,
  SWAP_REASONS,
  SwapWish,
} from '@/domain/course/entities/DateCourse'
import { toMinutes } from '@/domain/course/utils/freeTime'
import { isLocalDateString } from '@/domain/shared/localDate'
import { PlannerError } from '@/infrastructure/ai/plannerError'
import { assertPlannerConfigured } from '@/infrastructure/ai/plannerModel'
import { CourseStop, swapStop } from '@/infrastructure/ai/stopSwap'
import { throwQuotaUnavailable } from '@/infrastructure/api/courseQuota'
import { badRequest, createHandler, parsePreferredSource } from '@/infrastructure/api/createHandler'
import type { CourseDeps } from '@/infrastructure/api/handlers/datePlanner'

const MAX_STOPS = 6
const MAX_NAME_LENGTH = 60
/** What the model uses, and the kinds the couple picks from. */
const CATEGORIES = [...PLACE_KINDS, 'WALK', 'EXHIBITION', 'ETC'] as const

/** Neither the model nor the map search knows these, so asking must not cost a use. */
const UNKNOWABLE = /주차|가격|얼마|영업|몇\s*시|예약|휴무|웨이팅/

function parseStop(raw: unknown): CourseStop | null {
  if (!raw || typeof raw !== 'object') return null
  const stop = raw as Record<string, unknown>
  const place = parseText(MAX_NAME_LENGTH, stop.place)
  const proposedName = parseText(MAX_NAME_LENGTH, stop.proposedName)
  const { time, endTime, category, lat, lng } = stop
  if (!place || proposedName === undefined || !isOneOf(CATEGORIES, category)) return null
  if (typeof time !== 'string' || typeof endTime !== 'string') return null
  if (toMinutes(time) === null || toMinutes(endTime) === null) return null
  const hasPosition = Number.isFinite(lat) && Number.isFinite(lng)
  return {
    time,
    endTime,
    place,
    category,
    ...(proposedName && { proposedName }),
    ...(hasPosition && { lat: lat as number, lng: lng as number }),
  }
}

function parseId(raw: unknown): RecommendationId | null {
  const { day, number } = (raw ?? {}) as Record<string, unknown>
  const isNumber = Number.isInteger(number) && Number(number) >= 1 && Number(number) <= DAILY_COURSE_LIMIT
  return isLocalDateString(day) && isNumber ? { day, number: Number(number) } : null
}

function parseWish(body: Record<string, unknown>): SwapWish | null {
  const reasons = parseChoices(SWAP_REASONS, body.reasons)
  const text = parseText(MAX_SWAP_TEXT_LENGTH, body.text)
  return reasons && text !== undefined && (reasons.length > 0 || text) ? { reasons, text } : null
}

const SWAP_LIMIT_EXCEEDED = '이 추천에서 AI에게 부탁할 수 있는 횟수를 모두 썼어요.'

export const createCourseSwapHandler = ({ quota, model, ...guards }: CourseDeps) =>
  createHandler(guards, {
    name: 'course-swap',
    rateLimit: { limit: 10, windowMs: 60_000 },
    singleFlight: true,
    async handle(body, token) {
      const id = parseId(body.id)
      const wish = parseWish(body)
      const area = parseText(MAX_NAME_LENGTH, body.area)
      const answers = parseCourseAnswers(body.answers)
      const target = parseStop(body.target)
      const rawOthers =
        Array.isArray(body.others) && body.others.length < MAX_STOPS ? body.others : null
      if (!id || area === undefined || !answers || !target || !rawOthers) {
        throw badRequest('바꿀 장소의 정보가 올바르지 않습니다.')
      }
      const preferredSource = parsePreferredSource(body.preferredMap)
      if (!wish) throw badRequest('어떻게 바꾸고 싶은지 알려 주세요.')
      if (UNKNOWABLE.test(wish.text)) {
        throw badRequest(
          '가격, 영업시간, 주차, 예약은 확인할 수 없어요. 지도 링크에서 확인해 주세요. 횟수는 줄지 않았어요.'
        )
      }
      const others = rawOthers.map(parseStop).filter((stop) => stop !== null)
      if (others.length !== rawOthers.length) throw badRequest('코스의 정보가 올바르지 않습니다.')
      assertPlannerConfigured(model)

      const swapsLeftBefore = await quota.getSwapLeft(token, id).catch(throwQuotaUnavailable)
      if (swapsLeftBefore <= 0) {
        throw new PlannerError(SWAP_LIMIT_EXCEEDED, 429)
      }

      // Only deduct a swap after the AI and map search actually return a replacement place.
      let item: DateCourseItem
      try {
        item = await swapStop(model, { area, target, others, wish, answers, preferredSource })
      } catch (error: unknown) {
        if (error instanceof PlannerError && error.statusCode === 422) {
          return { item: null, message: error.message, swapsLeft: swapsLeftBefore }
        }
        throw error
      }

      const swapsLeft = await quota.takeSwap(token, id).catch(throwQuotaUnavailable)
      if (swapsLeft < 0) {
        throw new PlannerError(SWAP_LIMIT_EXCEEDED, 429)
      }
      return { item, message: null, swapsLeft }
    },
  })
