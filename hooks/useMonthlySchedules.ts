import { useCallback, useEffect, useState } from 'react'
import { Schedule } from '@/domain/schedule/entities/Schedule'
import { scheduleUseCase } from '@/infrastructure/di/usecases'
import { useCoupleStore } from './useCoupleStore'
import { useCoupleTableSync } from './useCoupleTableSync'
import { useScheduleRevision } from './useScheduleRevision'

/** Loads one month of the couple's schedules and keeps it in sync through Realtime. */
export function useMonthlySchedules(month: Date) {
  const coupleId = useCoupleStore((s) => s.couple?.id)
  const revision = useScheduleRevision((s) => s.revision)
  const [schedules, setSchedules] = useState<Schedule[]>([])
  const [error, setError] = useState<string | null>(null)
  const [loadedMonth, setLoadedMonth] = useState<string | null>(null)
  const [loadCount, setLoadCount] = useState(0)

  const year = month.getFullYear()
  const monthNumber = month.getMonth() + 1
  const monthKey = `${year}-${monthNumber}`

  useEffect(() => {
    if (!coupleId) return
    let active = true
    const load = async () => {
      const { data, error: loadError } = await scheduleUseCase.getMonthlySchedules(
        coupleId,
        year,
        monthNumber
      )
      if (!active) return
      setLoadedMonth(monthKey)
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
  }, [coupleId, year, monthNumber, monthKey, revision, loadCount])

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
    isLoaded: loadedMonth === monthKey,
    clearError: () => setError(null),
    deleteSchedule,
  }
}
