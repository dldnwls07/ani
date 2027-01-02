import { useState } from 'react'
import type { RouteStop } from '@/domain/course/utils/kakaoRoute'
import type { Schedule } from '@/domain/schedule/entities/Schedule'
import { placeSearchUseCase } from '@/infrastructure/di/usecases'

const MAX_PLACES = 10

/** Places of a day's shared schedules in the order they are visited. */
export function getPlacesInOrder(schedules: Schedule[]): string[] {
  return schedules
    .filter(({ scheduleType, isAllDay }) => scheduleType === 'SHARED' && !isAllDay)
    .sort((a, b) => Date.parse(a.startDatetime) - Date.parse(b.startDatetime))
    .map(({ locationData }) => locationData?.name.trim() ?? '')
    .filter((name, index, names) => name && name !== names[index - 1])
    .slice(0, MAX_PLACES)
}

export interface DayRouteStop extends RouteStop {
  /** Where the map found it, so a wrong branch can be noticed. */
  address?: string
}

interface DayRoute {
  day: string
  isLoading: boolean
  stops: DayRouteStop[] | null
  error: string | null
}

const FAILED = '장소를 불러오지 못했습니다.'

/** Finds a day's places on the map when asked. Only their names are saved with the schedules. */
export function useDayRoute(day: string) {
  const [route, setRoute] = useState<DayRoute | null>(null)
  // What was asked for another day is not shown on this one.
  const current = route?.day === day ? route : null

  const open = async (names: string[]) => {
    if (current?.isLoading) return
    setRoute({ day, isLoading: true, stops: null, error: null })
    const { data, error } = await placeSearchUseCase
      .locate(names)
      .catch(() => ({ data: null, error: FAILED }))
    // The name they saved stays. Only the position comes from the map.
    const stops =
      data?.map((place, i) => ({
        name: names[i],
        lat: place?.lat,
        lng: place?.lng,
        address: place?.address,
      })) ?? null
    setRoute((latest) =>
      latest?.day === day
        ? { day, isLoading: false, stops, error: stops ? null : (error ?? FAILED) }
        : latest
    )
  }

  return {
    stops: current?.stops ?? null,
    isLoading: current?.isLoading ?? false,
    error: current?.error ?? null,
    open,
    close: () => setRoute(null),
  }
}
