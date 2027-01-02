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

/** Finds a day's places on the map when asked. Only their names are saved with the schedules. */
export function useDayRoute() {
  const [stops, setStops] = useState<RouteStop[] | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const open = async (names: string[]) => {
    if (isLoading) return
    setIsLoading(true)
    setError(null)
    const { data, error: failure } = await placeSearchUseCase
      .locate(names)
      .catch(() => ({ data: null, error: '장소를 불러오지 못했습니다.' }))
    setIsLoading(false)
    if (failure || !data) setError(failure ?? '장소를 불러오지 못했습니다.')
    // The name they saved stays. Only the position comes from the map.
    else setStops(names.map((name, i) => ({ name, lat: data[i]?.lat, lng: data[i]?.lng })))
  }

  return {
    stops,
    isLoading,
    error,
    open,
    close: () => setStops(null),
    clearError: () => setError(null),
  }
}
