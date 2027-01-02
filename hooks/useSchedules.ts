import { useEffect, useRef, useState } from 'react'
import { Schedule } from '@/domain/schedule/entities/Schedule'
import { DateRange } from '@/domain/shared/types'
import { deviceCalendarUseCase, scheduleUseCase } from '@/infrastructure/di/usecases'
import { attempt } from './attempt'
import { useCoupleStore } from './useCoupleStore'
import { useCoupleTableSync } from './useCoupleTableSync'
import { useScheduleRevision } from './useScheduleRevision'

const NONE: { rangeKey: string | null; schedules: readonly Schedule[] } = {
  rangeKey: null,
  schedules: [],
}

const TRY_LATER = '잠시 후 다시 시도해 주세요.'

/** Copying a phone calendar reports every event on its own, hundreds at a time. */
const COPY_SETTLE_MS = 500

const mergeByStart = (a: readonly Schedule[], b: readonly Schedule[]) =>
  [...a, ...b].sort((x, y) => Date.parse(x.startDatetime) - Date.parse(y.startDatetime))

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
      const [{ data, error: loadError }, copied] = await Promise.all([
        attempt(() => scheduleUseCase.getSchedules(coupleId, range), TRY_LATER),
        attempt(() => deviceCalendarUseCase.getEvents(coupleId, range), TRY_LATER),
      ])
      if (!active) return
      setLoadedRange(rangeKey)
      if (loadError !== null) {
        setError(`일정을 불러오지 못했습니다: ${loadError}`)
        // What was loaded for other days says nothing about these.
        setShown((shown) => (shown.rangeKey === rangeKey ? shown : NONE))
        return
      }
      // The couple's own schedules are there even when the copies from the phones are not.
      setError(copied.error && `아이폰 달력 일정을 불러오지 못했습니다: ${copied.error}`)
      setShown({ rangeKey, schedules: copied.data ? mergeByStart(data, copied.data) : data })
    }

    void load()
    return () => {
      active = false
    }
  }, [coupleId, startMs, endMs, rangeKey, revision, loadCount])

  const reload = () => setLoadCount((count) => count + 1)
  const settling = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(settling.current), [])
  const hasRow = (id: string) => schedules.some((schedule) => schedule.id === id)
  useCoupleTableSync({ table: 'schedules', coupleId, hasRow, onChange: reload })
  useCoupleTableSync({
    table: 'external_events',
    coupleId,
    hasRow,
    onChange: () => {
      clearTimeout(settling.current)
      settling.current = setTimeout(reload, COPY_SETTLE_MS)
    },
  })

  return {
    schedules,
    error,
    isLoaded: loadedRange === rangeKey,
    retry: () => {
      setError(null)
      setLoadedRange(null)
      reload()
    },
  }
}
