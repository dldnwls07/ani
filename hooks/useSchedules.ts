import { useEffect, useState } from 'react'
import { Schedule } from '@/domain/schedule/entities/Schedule'
import { DateRange } from '@/domain/shared/types'
import { scheduleUseCase } from '@/infrastructure/di/usecases'
import { attempt } from './attempt'
import { useCoupleStore } from './useCoupleStore'
import { useCoupleTableSync } from './useCoupleTableSync'
import { useScheduleRevision } from './useScheduleRevision'

const NONE: { rangeKey: string | null; schedules: readonly Schedule[] } = {
  rangeKey: null,
  schedules: [],
}

/** Loads the couple's schedules that overlap `range` and keeps them in sync through Realtime. */
export function useSchedules({ start, end }: DateRange) {
  const coupleId = useCoupleStore((s) => s.couple?.id)
  const revision = useScheduleRevision((s) => s.revision)
  const [{ schedules }, setShown] = useState(NONE)
  const [error, setError] = useState<string | null>(null)
  /** The range that was answered last, with schedules or an error. */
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
      const range = { start: new Date(startMs), end: new Date(endMs) }
      const { data, error: loadError } = await attempt(
        () => scheduleUseCase.getSchedules(coupleId, range),
        '잠시 후 다시 시도해 주세요.'
      )
      if (!active) return
      setLoadedRange(rangeKey)
      if (loadError !== null) {
        setError(`일정을 불러오지 못했습니다: ${loadError}`)
        // What was loaded for other days says nothing about these.
        setShown((shown) => (shown.rangeKey === rangeKey ? shown : NONE))
        return
      }
      setError(null)
      setShown({ rangeKey, schedules: data })
    }

    void load()
    return () => {
      active = false
    }
  }, [coupleId, startMs, endMs, rangeKey, revision, loadCount])

  const sync = {
    coupleId,
    hasRow: (id: string) => schedules.some((schedule) => schedule.id === id),
    onChange: () => setLoadCount((count) => count + 1),
  }
  useCoupleTableSync({ table: 'schedules', ...sync })
  useCoupleTableSync({ table: 'external_events', ...sync })

  return {
    schedules,
    error,
    isLoaded: loadedRange === rangeKey,
    retry: () => {
      setError(null)
      setLoadedRange(null)
      setLoadCount((count) => count + 1)
    },
  }
}
