import type { CourseFood } from '@/domain/course/entities/CourseAnswers'
import { COURSE_LABELS } from '@/domain/course/entities/courseLabels'
import { getDistanceKm, Place, PlaceKind } from '@/domain/course/entities/DateCourse'
import { keepOneArea } from '@/infrastructure/places/courseArea'
import {
  deduplicatePlaceResults,
  PlaceResult,
  ProviderSearchOutcome,
  searchKakao,
  searchNaver,
  toPlace,
} from '@/infrastructure/places/placeSearch'
import { findPlacesNamed } from '@/infrastructure/places/placeValidator'

const MAX_PLACES = 15
const MAX_FOOD_SEARCHES = 3

/** The map services match words, so a search for sights also finds restaurants that mention them. */
const CATEGORY_PATTERNS: Record<PlaceKind, RegExp> = {
  RESTAURANT: /^(?!.*(카페|커피|제과|베이커리)).*(음식|식당|한식|일식|중식|양식|분식|요리|술집|뷔페|고기|국수|회$)/,
  CAFE: /카페|커피|디저트|베이커리|제과|찻집/,
  SIGHT: /^(?!.*(자동차|음식점)).*(여행|관광|명소|공원|문화|예술|전시|미술|박물|갤러리|공연|테마|도서관|지명)/,
}

function getKeywords(kind: PlaceKind, foods: CourseFood[]): string[] {
  if (kind === 'CAFE') return ['카페']
  if (kind === 'SIGHT') return ['가볼만한곳', '전시', '공원']
  const meals = foods.filter((food) => food !== 'DESSERT').slice(0, MAX_FOOD_SEARCHES)
  return meals.length > 0 ? meals.map((food) => COURSE_LABELS.foods[food]) : ['맛집']
}

/** Merges outcomes from the map services. Null means none could answer, empty means none matched. */
function collectPlaces(answers: readonly (ProviderSearchOutcome | null)[]): PlaceResult[] | null {
  const outcomes = answers.filter((outcome) => outcome !== null)
  if (outcomes.every(({ results }) => results.length === 0)) {
    return outcomes.length === 0 || outcomes.some(({ failed }) => failed) ? null : []
  }
  return outcomes.reduce<PlaceResult[]>(
    (all, { results }) => deduplicatePlaceResults(all, results),
    []
  )
}

/** What the map services find in an area, shown as it is. Null when neither could be asked. */
export async function findNearbyPlaces(
  area: string,
  kind: PlaceKind,
  foods: CourseFood[],
  preferredSource?: 'naver' | 'kakao'
): Promise<Place[] | null> {
  const answers = await Promise.all(
    getKeywords(kind, foods).flatMap((keyword) =>
      preferredSource === 'kakao'
        ? [searchKakao(keyword, area), searchNaver(keyword, area)]
        : [searchNaver(keyword, area), searchKakao(keyword, area)]
    )
  )
  const found = collectPlaces(answers)
  if (found === null) return null
  const ofKind = found.filter(({ category }) => CATEGORY_PATTERNS[kind].test(category ?? ''))
  return keepOneArea(ofKind, area).slice(0, MAX_PLACES).map(toPlace)
}

/**
 * Free-text search on the map services, shown as it is. Kakao goes first so its direct map links
 * are kept when both services know the same place. Null when neither could be asked.
 */
export async function searchPlaces(query: string): Promise<Place[] | null> {
  const found = collectPlaces(await Promise.all([searchKakao(query), searchNaver(query)]))
  if (found === null) return null
  return found.filter(({ name }) => name !== '').slice(0, MAX_PLACES).map(toPlace)
}

/**
 * Finds saved place names on the map again, in the same order. Null for the ones not found, and
 * instead of the list when a search failed, which says nothing about the place.
 * Chains and common names exist many times, so the one closest to the day's other places is taken.
 */
export async function locatePlaces(names: string[]): Promise<(Place | null)[] | null> {
  const searches = await Promise.all(names.map((name) => findPlacesNamed(name)))
  if (searches.some(({ allProvidersFailed }) => allProvidersFailed)) return null

  const candidates = searches.map(({ matches }) => matches.filter(({ lat }) => lat !== undefined))
  const getDistanceToDay = (place: PlaceResult, ownIndex: number) =>
    candidates
      .filter((others, index) => index !== ownIndex && others.length > 0)
      .reduce(
        (sum, others) =>
          sum + Math.min(...others.map((other) => getDistanceKm(place, other) ?? Infinity)),
        0
      )
  return candidates.map((places, index) => {
    const [closest] = places
      .map((place) => ({ place, distance: getDistanceToDay(place, index) }))
      .sort((a, b) => a.distance - b.distance)
    return closest ? toPlace(closest.place) : null
  })
}
