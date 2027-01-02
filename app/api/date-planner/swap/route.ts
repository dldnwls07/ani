import { NextResponse } from 'next/server'
import {
  DAILY_COURSE_LIMIT,
  isOneOf,
  parseChoices,
  parseCourseAnswers,
  parseText,
} from '@/domain/course/entities/CourseAnswers'
import {
  MAX_SWAP_TEXT_LENGTH,
  PLACE_KINDS,
  RecommendationId,
  SWAP_REASONS,
  SwapWish,
} from '@/domain/course/entities/DateCourse'
import { toMinutes } from '@/domain/course/utils/freeTime'
import { PlannerError } from '@/infrastructure/ai/plannerError'
import { assertPlannerConfigured } from '@/infrastructure/ai/plannerModel'
import { CourseStop, swapStop } from '@/infrastructure/ai/stopSwap'
import { checkRateLimit, requireAuthenticatedUser } from '@/infrastructure/api/authGuard'
import { getCourseQuota } from '@/infrastructure/api/courseQuota'
import {
  badRequest,
  isCalendarDate,
  readJsonObject,
  throwQuotaUnavailable,
  toErrorResponse,
} from '@/infrastructure/api/routeHelpers'

const RATE_LIMIT = { limit: 10, windowMs: 60_000 }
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
  return isCalendarDate(day) && isNumber ? { day, number: Number(number) } : null
}

function parseWish(body: Record<string, unknown>): SwapWish | null {
  const reasons = parseChoices(SWAP_REASONS, body.reasons)
  const text = parseText(MAX_SWAP_TEXT_LENGTH, body.text)
  return reasons && text !== undefined && (reasons.length > 0 || text) ? { reasons, text } : null
}

export async function POST(req: Request) {
  const auth = await requireAuthenticatedUser(req)
  if (auth.errorResponse) return auth.errorResponse
  const rate = checkRateLimit(`course-swap:${auth.user.id}`, RATE_LIMIT)
  if (!rate.allowed) return rate.errorResponse
  const { body, errorResponse } = await readJsonObject(req)
  if (errorResponse) return errorResponse

  const id = parseId(body.id)
  const wish = parseWish(body)
  const area = parseText(MAX_NAME_LENGTH, body.area)
  const answers = parseCourseAnswers(body.answers)
  const target = parseStop(body.target)
  const rawOthers = Array.isArray(body.others) && body.others.length < MAX_STOPS ? body.others : null
  const others = rawOthers?.map(parseStop)
  if (!id || area === undefined || !answers || !target || !others) {
    return badRequest('바꿀 장소의 정보가 올바르지 않습니다.')
  }
  if (!wish) return badRequest('어떻게 바꾸고 싶은지 알려 주세요.')
  if (UNKNOWABLE.test(wish.text)) {
    return badRequest(
      '가격, 영업시간, 주차, 예약은 확인할 수 없어요. 지도 링크에서 확인해 주세요. 횟수는 줄지 않았어요.'
    )
  }
  const validOthers = others.filter((stop) => stop !== null)
  if (validOthers.length !== others.length) {
    return badRequest('코스의 정보가 올바르지 않습니다.')
  }

  try {
    assertPlannerConfigured()
    const swapsLeft = await getCourseQuota().takeSwap(auth.token, id).catch(throwQuotaUnavailable)
    if (swapsLeft < 0) {
      throw new PlannerError('이 추천에서 AI에게 부탁할 수 있는 횟수를 모두 썼어요.', 429)
    }

    // Counted from here on, so a failure also tells how many are left.
    try {
      const item = await swapStop({ area, target, others: validOthers, wish, answers })
      return NextResponse.json({ data: { item, message: null, swapsLeft } })
    } catch (error: unknown) {
      if (!(error instanceof PlannerError)) throw error
      return NextResponse.json({ data: { item: null, message: error.message, swapsLeft } })
    }
  } catch (error: unknown) {
    return toErrorResponse(error, 'CourseSwap API')
  }
}
