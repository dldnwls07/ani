// ============================================================
// A recommended date course and the places in it (Domain layer)
// ============================================================

import type { CourseFood } from '@/domain/course/entities/CourseAnswers'

export interface Coordinates {
  readonly lat: number
  readonly lng: number
}

/** A real place from a map service. */
export interface Place extends Partial<Coordinates> {
  readonly name: string
  readonly address: string
  readonly mapUrl?: string
  readonly source: 'naver' | 'kakao'
}

export interface DateCourseItem extends Partial<Coordinates> {
  readonly time: string
  readonly endTime?: string
  readonly place: string
  /**
   * The name the model itself gave. Only this may go back to the model: the terms of the map
   * services do not allow passing their results on. Missing when the couple picked the place.
   */
  readonly proposedName?: string
  readonly recommendation: string
  readonly category: string
  readonly address?: string
  readonly mapUrl?: string
  readonly source?: 'naver' | 'kakao'
  readonly verified?: boolean
}

export const COURSES_PER_RECOMMENDATION = 3

export interface DateCourse {
  /** A few words that tell it apart from the other courses. */
  readonly theme: string
  readonly title: string
  readonly description: string
  readonly reason: string
  /** Where it takes place, as the couple or the model put it. */
  readonly area: string
  readonly items: readonly DateCourseItem[]
}

/** Which recommendation of an account this is: the `number`-th of `day`. */
export interface RecommendationId {
  /** YYYY-MM-DD in Korean time. */
  readonly day: string
  readonly number: number
}

/** What one request gives: courses to choose from. */
export interface Recommendation {
  readonly id: RecommendationId
  readonly courses: readonly DateCourse[]
  readonly swapsLeft: number
}

/** They named a food, but the course has no place to eat. Dessert needs no meal. */
export const lacksMeal = ({ items }: Pick<DateCourse, 'items'>, foods: readonly CourseFood[]): boolean =>
  foods.some((food) => food !== 'DESSERT') &&
  !items.some(({ category }) => category === 'RESTAURANT')

export const PLACE_KINDS = ['RESTAURANT', 'CAFE', 'SIGHT'] as const
export type PlaceKind = (typeof PLACE_KINDS)[number]

export const SWAP_REASONS = ['CLOSER', 'OTHER_KIND', 'QUIETER'] as const
export type SwapReason = (typeof SWAP_REASONS)[number]
export const MAX_SWAP_TEXT_LENGTH = 60
export const MAX_PLACE_QUERY_LENGTH = 100

/** What is wrong with a place and what they would like instead. */
export interface SwapWish {
  readonly reasons: readonly SwapReason[]
  readonly text: string
}

/** Straight-line distance. Enough to tell near from far inside a town. */
export function getDistanceKm(a: Partial<Coordinates>, b: Partial<Coordinates>): number | null {
  if (a.lat === undefined || a.lng === undefined || b.lat === undefined || b.lng === undefined) {
    return null
  }
  const toRadians = Math.PI / 180
  const x = (b.lng - a.lng) * toRadians * Math.cos(((a.lat + b.lat) / 2) * toRadians)
  const y = (b.lat - a.lat) * toRadians
  return Math.hypot(x, y) * 6371
}
