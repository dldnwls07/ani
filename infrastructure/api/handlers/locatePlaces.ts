import { parseText } from '@/domain/course/entities/CourseAnswers'
import { PlannerError } from '@/infrastructure/ai/plannerError'
import { badRequest, createHandler, GuardDeps } from '@/infrastructure/api/createHandler'
import { locatePlaces } from '@/infrastructure/places/nearbyPlaces'

const MAX_NAMES = 10
const MAX_NAME_LENGTH = 100

/** Finds the places of a day again for its route. Positions are not stored, see AGENTS.md. */
export const createLocatePlacesHandler = (deps: GuardDeps) =>
  createHandler(deps, {
    name: 'places-locate',
    rateLimit: { limit: 10, windowMs: 60_000 },
    async handle(body) {
      const names = Array.isArray(body.names)
        ? body.names.map((name) => parseText(MAX_NAME_LENGTH, name))
        : []
      if (names.length === 0 || names.length > MAX_NAMES || !names.every((name) => name)) {
        throw badRequest('장소 이름이 올바르지 않습니다.')
      }
      const places = await locatePlaces(names as string[])
      if (!places) throw new PlannerError('장소를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.', 503)
      return places
    },
  })
