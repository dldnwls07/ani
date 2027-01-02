import type { CourseFood } from '@/domain/course/entities/CourseAnswers'
import { COURSE_LABELS } from '@/domain/course/entities/courseLabels'
import type { Place, PlaceKind } from '@/domain/course/entities/DateCourse'
import { keepOneArea } from '@/infrastructure/places/courseArea'
import {
  deduplicatePlaceResults,
  searchKakao,
  searchNaver,
  toPlace,
  verifySinglePlace,
} from '@/infrastructure/places/placeValidator'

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

/** What the map services find in an area, shown as it is. Null when neither could be asked. */
export async function findNearbyPlaces(
  area: string,
  kind: PlaceKind,
  foods: CourseFood[]
): Promise<Place[] | null> {
  const outcomes = await Promise.all(
    getKeywords(kind, foods).flatMap((keyword) => [
      searchNaver(keyword, area),
      searchKakao(keyword, area),
    ])
  )
  if (outcomes.every(({ failed, results }) => failed || results.length === 0)) {
    return outcomes.some(({ failed }) => failed) ? null : []
  }
  const found = outcomes.reduce<ReturnType<typeof deduplicatePlaceResults>>(
    (all, { results }) => deduplicatePlaceResults(all, results),
    []
  )
  const ofKind = found.filter(({ category }) => CATEGORY_PATTERNS[kind].test(category ?? ''))
  return keepOneArea(ofKind, area).slice(0, MAX_PLACES).map(toPlace)
}

/** Finds saved place names on the map again, in the same order. Null for the ones not found. */
export async function locatePlaces(names: string[]): Promise<(Place | null)[]> {
  const matches = await Promise.all(names.map(async (name) => (await verifySinglePlace(name)).matched))
  const nearby = new Set(keepOneArea(matches.filter((place) => place !== null), ''))
  return matches.map((place) => (place && nearby.has(place) ? toPlace(place) : null))
}
