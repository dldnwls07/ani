import { useEffect, useRef, useState } from 'react'
import { Schedule } from '@/domain/schedule/entities/Schedule'
import { DateRange } from '@/domain/shared/types'
import {
  deviceCalendarUseCase,
  scheduleCacheUseCase,
  scheduleUseCase,
} from '@/infrastructure/di/usecases'
import { attempt } from './attempt'
import { useAuthStore } from './useAuthStore'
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

const toRangeKey = (startMs: number, endMs: number) => `${startMs}-${endMs}`

const mergeByStart = (a: readonly Schedule[], b: readonly Schedule[]) =>
  [...a, ...b].sort((x, y) => Date.parse(x.startDatetime) - Date.parse(y.startDatetime))

function parsePrefetchKey(prefetchKey: string): { key: string; range: DateRange }[] {
  if (!prefetchKey) return []
  return prefetchKey.split('|').flatMap((part) => {
    const [startText, endText] = part.split('-')
    const startMs = Number(startText)
    const endMs = Number(endText)
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return []
    return [{ key: part, range: { start: new Date(startMs), end: new Date(endMs) } }]
  })
}

/** Loads the couple's schedules that overlap `range`, serves SWR cache offline, and syncs via Realtime. */
export function useSchedules({ start, end }: DateRange, prefetchRanges: readonly DateRange[] = []) {
  const userId = useAuthStore((s) => s.user?.id)
  const coupleId = useCoupleStore((s) => s.couple?.id)
  const revision = useScheduleRevision((s) => s.revision)
  const [shown, setShown] = useState(NONE)
  const [error, setError] = useState<string | null>(null)
  /** The range that was answered last, with schedules or an error. */
  const [loadedRange, setLoadedRange] = useState<string | null>(null)
  const [loadCount, setLoadCount] = useState(0)

  // Callers may build a new range on every render; only a different one reloads.
  const startMs = start.getTime()
  const endMs = end.getTime()
  const rangeKey = toRangeKey(startMs, endMs)
  const prefetchKey = prefetchRanges
    .map((range) => toRangeKey(range.start.getTime(), range.end.getTime()))
    .join('|')

  const cachedEntry =
    coupleId && userId ? scheduleCacheUseCase?.getMemory({ coupleId, userId }, rangeKey) ?? null : null
  const schedules =
    shown.rangeKey === rangeKey ? shown.schedules : (cachedEntry?.schedules ?? [])

  useEffect(() => {
    if (!coupleId) return
    let active = true
    let networkFinished = false
    const scope = userId ? { coupleId, userId } : null
    const hasMemory = scope ? scheduleCacheUseCase?.getMemory(scope, rangeKey) !== null : false

    if (scope && !hasMemory && scheduleCacheUseCase) {
      void scheduleCacheUseCase.loadPersisted(scope, rangeKey).then((persisted) => {
        if (active && !networkFinished && persisted !== null) {
          setShown({ rangeKey, schedules: persisted })
        }
      })
    }

    const fetchRange = async (range: DateRange) =>
      Promise.all([
        attempt(() => scheduleUseCase.getSchedules(coupleId, range), TRY_LATER),
        attempt(() => deviceCalendarUseCase.getEvents(coupleId, range), TRY_LATER),
      ])

    const prefetchAdjacent = async () => {
      if (!scope || !scheduleCacheUseCase) return
      for (const { key, range } of parsePrefetchKey(prefetchKey)) {
        if (!active || key === rangeKey) continue
        const existing = scheduleCacheUseCase.getMemory(scope, key)
        if (existing && existing.revision === revision) continue
        const [primary, copied] = await fetchRange(range)
        if (!active || primary.error !== null) continue
        const merged = copied.data ? mergeByStart(primary.data, copied.data) : primary.data
        scheduleCacheUseCase.save(scope, key, merged, revision)
      }
    }

    const load = async () => {
      const range = { start: new Date(startMs), end: new Date(endMs) }
      const [{ data, error: loadError }, copied] = await fetchRange(range)
      networkFinished = true
      if (!active) return
      setLoadedRange(rangeKey)
      if (loadError !== null) {
        setError(`일정을 불러오지 못했습니다: ${loadError}`)
        // Keep cached data for this range when offline, otherwise never show another range's items.
        setShown((prev) => {
          if (prev.rangeKey === rangeKey) return prev
          const memory = scope ? scheduleCacheUseCase?.getMemory(scope, rangeKey)?.schedules : null
          return memory ? { rangeKey, schedules: memory } : NONE
        })
        return
      }
      // The couple's own schedules are there even when the copies from the phones are not.
      const merged = copied.data ? mergeByStart(data, copied.data) : data
      setError(copied.error && `아이폰 달력 일정을 불러오지 못했습니다: ${copied.error}`)
      setShown({ rangeKey, schedules: merged })
      if (scope) scheduleCacheUseCase?.save(scope, rangeKey, merged, revision)
      void prefetchAdjacent()
    }

    void load()
    return () => {
      active = false
    }
  }, [coupleId, userId, startMs, endMs, rangeKey, prefetchKey, revision, loadCount])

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
