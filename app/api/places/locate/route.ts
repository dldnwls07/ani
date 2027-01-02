import { NextResponse } from 'next/server'
import { parseText } from '@/domain/course/entities/CourseAnswers'
import { checkRateLimit, requireAuthenticatedUser } from '@/infrastructure/api/authGuard'
import { badRequest, readJsonObject, toErrorResponse } from '@/infrastructure/api/routeHelpers'
import { locatePlaces } from '@/infrastructure/places/nearbyPlaces'

const RATE_LIMIT = { limit: 10, windowMs: 60_000 }
const MAX_NAMES = 10
const MAX_NAME_LENGTH = 100

/** Finds the places of a day again for its route. Positions are not stored, see AGENTS.md. */
export async function POST(req: Request) {
  const auth = await requireAuthenticatedUser(req)
  if (auth.errorResponse) return auth.errorResponse
  const rate = checkRateLimit(`places-locate:${auth.user.id}`, RATE_LIMIT)
  if (!rate.allowed) return rate.errorResponse
  const { body, errorResponse } = await readJsonObject(req)
  if (errorResponse) return errorResponse

  const names = Array.isArray(body.names)
    ? body.names.map((name) => parseText(MAX_NAME_LENGTH, name))
    : []
  if (names.length === 0 || names.length > MAX_NAMES || !names.every((name) => name)) {
    return badRequest('장소 이름이 올바르지 않습니다.')
  }

  try {
    return NextResponse.json({ data: await locatePlaces(names as string[]) })
  } catch (error: unknown) {
    return toErrorResponse(error, 'LocatePlaces API')
  }
}
