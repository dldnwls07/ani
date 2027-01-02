import { parseText } from '@/domain/course/entities/CourseAnswers'
import { MAX_PLACE_QUERY_LENGTH } from '@/domain/course/entities/DateCourse'
import { PlannerError } from '@/infrastructure/ai/plannerError'
import { badRequest, createHandler, GuardDeps } from '@/infrastructure/api/createHandler'
import { searchPlaces } from '@/infrastructure/places/nearbyPlaces'

/** Free-text place search straight from the map services. No model is involved and nothing is stored. */
export const createSearchPlacesHandler = (deps: GuardDeps) =>
  createHandler(deps, {
    name: 'places-search',
    rateLimit: { limit: 30, windowMs: 60_000 },
    async handle(body) {
      const query = parseText(MAX_PLACE_QUERY_LENGTH, body.query)
      if (!query) throw badRequest('검색어가 올바르지 않습니다.')
      const places = await searchPlaces(query)
      if (!places) throw new PlannerError('장소를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.', 503)
      return places
    },
  })
