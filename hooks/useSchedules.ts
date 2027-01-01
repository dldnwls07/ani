import { useCallback, useEffect, useState } from 'react'
import { Schedule } from '@/domain/schedule/entities/Schedule'
import { DateRange } from '@/domain/shared/types'
import { scheduleUseCase } from '@/infrastructure/di/usecases'
import { useCoupleStore } from './useCoupleStore'
import { useCoupleTableSync } from './useCoupleTableSync'
import { useScheduleRevision } from './useScheduleRevision'

/** Loads the couple's schedules that overlap `range` and keeps them in sync through Realtime. */
export function useSchedules({ start, end }: DateRange) {
  const coupleId = useCoupleStore((s) => s.couple?.id)
  const revision = useScheduleRevision((s) => s.revision)
  const [schedules, setSchedules] = useState<Schedule[]>([])
  const [error, setError] = useState<string | null>(null)
  const [loadedRange, setLoadedRange] = useState<string | null>(null)
  const [loadCount, setLoadCount] = useState(0)

  // Callers may build a new range on every render; only a different one reloads.
  const startMs = start.getTime()
  const endMs = end.getTime()
  const rangeKey = `${startMs}-${endMs}`

  useEffect(() => {
    if (!coupleId) return
    let active = true
    const load = async () => {
      const { data, error: loadError } = await scheduleUseCase.getSchedules(coupleId, {
        start: new Date(startMs),
        end: new Date(endMs),
      })
      if (!active) return
      setLoadedRange(rangeKey)
      if (loadError) {
        setError(`일정을 불러오지 못했습니다: ${loadError}`)
        return
      }
      setError(null)
      if (data) setSchedules(data)
    }

    void load()
    return () => {
      active = false
    }
  }, [coupleId, startMs, endMs, rangeKey, revision, loadCount])

  useCoupleTableSync({
    table: 'schedules',
    coupleId,
    hasRow: (id) => schedules.some((schedule) => schedule.id === id),
    onChange: () => setLoadCount((count) => count + 1),
  })

  const deleteSchedule = useCallback(async (id: string) => {
    setError(null)
    const { error: deleteError } = await scheduleUseCase.deleteSchedule(id)
    if (deleteError) {
      setError(`일정 삭제에 실패했습니다: ${deleteError}`)
      return false
    }
    useScheduleRevision.getState().bump()
    return true
  }, [])

  return {
    schedules,
    error,
    isLoaded: loadedRange === rangeKey,
    clearError: () => setError(null),
    deleteSchedule,
  }
}
