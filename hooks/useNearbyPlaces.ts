import { useEffect, useState } from 'react'
import type { CourseFood } from '@/domain/course/entities/CourseAnswers'
import type { Place, PlaceKind } from '@/domain/course/entities/DateCourse'
import { placeSearchUseCase } from '@/infrastructure/di/usecases'
import { attempt } from './attempt'
import { useAuthStore } from './useAuthStore'

interface Found {
  places: readonly Place[] | null
  error: string | null
}

const NO_FOODS: CourseFood[] = []

/** Places of an area by kind. Kept only while the screen is open, so nothing is stored. */
export function useNearbyPlaces(area: string, kind: PlaceKind, foods: readonly CourseFood[] = NO_FOODS) {
  const preferredMap = useAuthStore((s) => s.user?.preferredMap)
  const [found, setFound] = useState<Partial<Record<string, Found>>>({})
  const key = `${preferredMap ?? 'default'}:${kind}`
  const current = found[key]
  const isMissing = !current

  useEffect(() => {
    if (!isMissing) return
    let isCurrent = true
    void attempt(
      () =>
        preferredMap
          ? placeSearchUseCase.findNearby(area, kind, foods, preferredMap)
          : placeSearchUseCase.findNearby(area, kind, foods),
      '장소를 불러오지 못했습니다.'
    ).then(({ data, error }) => {
      if (isCurrent) setFound((all) => ({ ...all, [key]: { places: data, error } }))
    })
    return () => {
      isCurrent = false
    }
  }, [area, kind, foods, preferredMap, key, isMissing])

  return {
    places: current?.places ?? null,
    error: current?.error ?? null,
    isLoading: isMissing,
    retry: () => setFound((all) => ({ ...all, [key]: undefined })),
  }
}
