import { COURSE_FOODS, isOneOf, parseChoices, parseText } from '@/domain/course/entities/CourseAnswers'
import { PLACE_KINDS } from '@/domain/course/entities/DateCourse'
import { PlannerError } from '@/infrastructure/ai/plannerError'
import {
  badRequest,
  createHandler,
  GuardDeps,
  parsePreferredSource,
} from '@/infrastructure/api/createHandler'
import { findNearbyPlaces } from '@/infrastructure/places/nearbyPlaces'

const MAX_AREA_LENGTH = 60

/** Places of an area straight from the map services. No model is involved and nothing is stored. */
export const createNearbyPlacesHandler = (deps: GuardDeps) =>
  createHandler(deps, {
    name: 'places-nearby',
    rateLimit: { limit: 30, windowMs: 60_000 },
    async handle(body) {
      const area = parseText(MAX_AREA_LENGTH, body.area)
      const foods = parseChoices(COURSE_FOODS, body.foods)
      if (!area || !foods || !isOneOf(PLACE_KINDS, body.kind)) {
        throw badRequest('지역이나 종류가 올바르지 않습니다.')
      }
      const preferredSource = parsePreferredSource(body.preferredMap)
      const places = await findNearbyPlaces(area, body.kind, foods, preferredSource)
      if (!places) throw new PlannerError('장소를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.', 503)
      return places
    },
  })
