import { useCallback, useEffect, useId, useState } from 'react'
import { Schedule } from '@/domain/schedule/entities/Schedule'
import { scheduleUseCase } from '@/infrastructure/di/usecases'
import { supabaseBrowser } from '@/infrastructure/supabase/client'
import { useCoupleStore } from './useCoupleStore'
import { useScheduleRevision } from './useScheduleRevision'

/** Loads one month of the couple's schedules and keeps it in sync through Realtime. */
export function useMonthlySchedules(month: Date) {
  const coupleId = useCoupleStore((s) => s.couple?.id)
  const revision = useScheduleRevision((s) => s.revision)
  const [schedules, setSchedules] = useState<Schedule[]>([])
  const [error, setError] = useState<string | null>(null)
  const [isLoaded, setIsLoaded] = useState(false)
  // Realtime rejects a second subscription on the same topic, so each mounted list needs its own.
  const listId = useId()

  const year = month.getFullYear()
  const monthNumber = month.getMonth() + 1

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
      setIsLoaded(true)
      if (loadError) {
        setError(`일정을 불러오지 못했습니다: ${loadError}`)
        return
      }
      setError(null)
      if (data) setSchedules(data)
    }

    void load()

    const channel = supabaseBrowser
      .channel(`calendar-sync-${coupleId}-${listId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'schedules',
          filter: `couple_id=eq.${coupleId}`,
        },
        () => void load()
      )
      .subscribe()

    return () => {
      active = false
      void supabaseBrowser.removeChannel(channel)
    }
  }, [coupleId, year, monthNumber, revision, listId])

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

  return { schedules, error, isLoaded, clearError: () => setError(null), deleteSchedule }
}
