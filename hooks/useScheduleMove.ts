import { useEffect, useRef, useState } from 'react'
import { formatMinutes } from '@/domain/course/utils/freeTime'
import { Schedule } from '@/domain/schedule/entities/Schedule'
import { isOccurrence } from '@/domain/schedule/utils/recurrence'
import { withStartTime } from '@/domain/schedule/utils/scheduleDate'
import { getDeviceTimeZone } from '@/domain/shared/timeZone'
import { scheduleUseCase } from '@/infrastructure/di/usecases'
import { attempt } from './attempt'
import { getScheduleKey } from './scheduleLabels'
import { useAuthStore } from './useAuthStore'
import { useScheduleRevision } from './useScheduleRevision'
import { showToast } from './useToast'

interface Move {
  readonly key: string
  readonly times: Pick<Schedule, 'startDatetime' | 'endDatetime'>
  /** The list that was shown when the move was saved. The next one already contains it. */
  readonly savedOver: readonly Schedule[] | null
}

/** Moves a schedule to another time of its day. It shows there at once and goes back on a failure. */
export function useScheduleMove(loaded: readonly Schedule[]) {
  const userId = useAuthStore((s) => s.user?.id)
  const [move, setMove] = useState<Move | null>(null)
  const latest = useRef(loaded)
  useEffect(() => {
    latest.current = loaded
  }, [loaded])

  const pending = move && (move.savedOver === null || move.savedOver === loaded) ? move : null
  const isMoving = (schedule: Schedule) => getScheduleKey(schedule) === pending?.key
  const schedules = pending
    ? loaded.map((item) => (isMoving(item) ? { ...item, ...pending.times } : item))
    : loaded

  const save = async (schedule: Schedule, startMinute: number) => {
    if (!userId) return
    const time = formatMinutes(startMinute)
    const { start, end } = withStartTime(
      { start: new Date(schedule.startDatetime), end: new Date(schedule.endDatetime) },
      time
    )
    const key = getScheduleKey(schedule)
    const times = { startDatetime: start.toISOString(), endDatetime: end.toISOString() }
    const changes = { ...times, isAllDay: false, timeZone: getDeviceTimeZone() }
    setMove({ key, times, savedOver: null })

    const { error } = await attempt(
      () =>
        isOccurrence(schedule)
          ? scheduleUseCase.updateOccurrence(schedule, userId, changes)
          : scheduleUseCase.updateSchedule(schedule.id, changes),
      '잠시 후 다시 시도해 주세요.'
    )
    if (error !== null) {
      setMove(null)
      showToast(`일정을 옮기지 못했습니다: ${error}`)
      return
    }
    setMove({ key, times, savedOver: latest.current })
    useScheduleRevision.getState().bump()
    showToast(isOccurrence(schedule) ? `이날만 ${time} 시작으로 옮겼어요` : `${time} 시작으로 옮겼어요`)
  }

  return {
    schedules,
    /** Whether what is shown is ahead of the list, so that it must not be edited yet. */
    isMoving,
    /**
     * Missing until the list contains the last move: two cannot overtake each other, and a day of a
     * series has a row of its own by then.
     */
    move: pending
      ? undefined
      : (schedule: Schedule, startMinute: number) => void save(schedule, startMinute),
  }
}
