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

function getKeywords(kind: PlaceKind, foods: CourseFood[]): string[] {
  if (kind === 'CAFE') return ['카페']
  if (kind === 'SIGHT') return ['가볼만한곳', '전시']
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
  return keepOneArea(found, area).slice(0, MAX_PLACES).map(toPlace)
}

/** Finds saved place names on the map again, in the same order. Null for the ones not found. */
export async function locatePlaces(names: string[]): Promise<(Place | null)[]> {
  const matches = await Promise.all(names.map(async (name) => (await verifySinglePlace(name)).matched))
  const nearby = new Set(keepOneArea(matches.filter((place) => place !== null), ''))
  return matches.map((place) => (place && nearby.has(place) ? toPlace(place) : null))
}
