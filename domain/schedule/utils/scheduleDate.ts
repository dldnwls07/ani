// ============================================================
// Schedule Date Utilities (Domain layer)
// ============================================================
import { Schedule } from '@/domain/schedule/entities/Schedule'

/**
 * Returns true if the schedule interval [startDatetime, endDatetime]
 * overlaps any part of the local calendar day represented by `day`.
 */
export function doesScheduleOverlapDay(
  schedule: Pick<Schedule, 'startDatetime' | 'endDatetime'>,
  day: Date
): boolean {
  const start = new Date(schedule.startDatetime)
  const end = new Date(schedule.endDatetime)
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return false
  }

  const dayStart = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, 0, 0, 0)
  const dayEnd = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 23, 59, 59, 999)

  return start <= dayEnd && end >= dayStart
}
