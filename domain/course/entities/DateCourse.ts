// ============================================================
// A recommended date course and the places in it (Domain layer)
// ============================================================

import type { CourseFood } from '@/domain/course/entities/CourseAnswers'

export interface Coordinates {
  lat: number
  lng: number
}

/** A real place from a map service. */
export interface Place extends Partial<Coordinates> {
  name: string
  address: string
  mapUrl?: string
  source: 'naver' | 'kakao'
}

export interface DateCourseItem extends Partial<Coordinates> {
  time: string
  endTime?: string
  place: string
  /**
   * The name the model itself gave. Only this may go back to the model: the terms of the map
   * services do not allow passing their results on. Missing when the couple picked the place.
   */
  proposedName?: string
  recommendation: string
  category: string
  address?: string
  mapUrl?: string
  source?: 'naver' | 'kakao'
  verified?: boolean
}

export const COURSES_PER_RECOMMENDATION = 3

export interface DateCourse {
  /** A few words that tell it apart from the other courses. */
  theme: string
  title: string
  description: string
  reason: string
  /** Where it takes place, as the couple or the model put it. */
  area: string
  items: DateCourseItem[]
}

/** Which recommendation of an account this is: the `number`-th of `day`. */
export interface RecommendationId {
  /** YYYY-MM-DD in Korean time. */
  day: string
  number: number
}

/** What one request gives: courses to choose from. */
export interface Recommendation {
  id: RecommendationId
  courses: DateCourse[]
  swapsLeft: number
}

/** They named a food, but the course has no place to eat. Dessert needs no meal. */
export const lacksMeal = ({ items }: Pick<DateCourse, 'items'>, foods: CourseFood[]): boolean =>
  foods.some((food) => food !== 'DESSERT') &&
  !items.some(({ category }) => category === 'RESTAURANT')

export const PLACE_KINDS = ['RESTAURANT', 'CAFE', 'SIGHT'] as const
export type PlaceKind = (typeof PLACE_KINDS)[number]

export const SWAP_REASONS = ['CLOSER', 'OTHER_KIND', 'QUIETER'] as const
export type SwapReason = (typeof SWAP_REASONS)[number]
export const MAX_SWAP_TEXT_LENGTH = 60

/** What is wrong with a place and what they would like instead. */
export interface SwapWish {
  reasons: SwapReason[]
  text: string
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
