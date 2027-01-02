import { NextResponse } from 'next/server'
import { COURSE_FOODS, isOneOf, parseChoices, parseText } from '@/domain/course/entities/CourseAnswers'
import { PLACE_KINDS } from '@/domain/course/entities/DateCourse'
import { PlannerError } from '@/infrastructure/ai/plannerError'
import { checkRateLimit, requireAuthenticatedUser } from '@/infrastructure/api/authGuard'
import { badRequest, readJsonObject, toErrorResponse } from '@/infrastructure/api/routeHelpers'
import { findNearbyPlaces } from '@/infrastructure/places/nearbyPlaces'

const RATE_LIMIT = { limit: 30, windowMs: 60_000 }
const MAX_AREA_LENGTH = 60

/** Places of an area straight from the map services. No model is involved and nothing is stored. */
export async function POST(req: Request) {
  const auth = await requireAuthenticatedUser(req)
  if (auth.errorResponse) return auth.errorResponse
  const rate = checkRateLimit(`places-nearby:${auth.user.id}`, RATE_LIMIT)
  if (!rate.allowed) return rate.errorResponse
  const { body, errorResponse } = await readJsonObject(req)
  if (errorResponse) return errorResponse

  const area = parseText(MAX_AREA_LENGTH, body.area)
  const foods = parseChoices(COURSE_FOODS, body.foods)
  if (!area || !foods || !isOneOf(PLACE_KINDS, body.kind)) {
    return badRequest('지역이나 종류가 올바르지 않습니다.')
  }

  try {
    const places = await findNearbyPlaces(area, body.kind, foods)
    if (!places) throw new PlannerError('장소를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.', 503)
    return NextResponse.json({ data: places })
  } catch (error: unknown) {
    return toErrorResponse(error, 'NearbyPlaces API')
  }
}
