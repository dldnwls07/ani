// ============================================================
// Schedule date rules (Domain layer). Terms follow RFC 5545: a schedule is a VEVENT, its end is
// exclusive, and moving its start keeps its duration.
// ============================================================
import {
  addDays,
  addMilliseconds,
  addMinutes,
  differenceInCalendarDays,
  endOfDay,
  isSameDay,
  set,
  startOfDay,
} from 'date-fns'
import { Schedule } from '@/domain/schedule/entities/Schedule'
import { getNextHalfHour, getTimeRange, parseTimeParts } from '@/domain/shared/localDate'
import { DateRange } from '@/domain/shared/types'

type ScheduleTimes = Pick<Schedule, 'startDatetime' | 'endDatetime'>

const DAY_MS = 24 * 60 * 60 * 1000

function firstAndLastInstant({ startDatetime, endDatetime }: ScheduleTimes): DateRange | null {
  const start = new Date(startDatetime)
  const end = new Date(endDatetime)
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null
  // The end is exclusive: a schedule ending at midnight does not reach the next day.
  return { start, end: end > start ? addMilliseconds(end, -1) : start }
}

/** Whether the schedule takes up any part of the local calendar day. */
export function doesScheduleOverlapDay(schedule: ScheduleTimes, day: Date): boolean {
  const range = firstAndLastInstant(schedule)
  return range !== null && range.start <= endOfDay(day) && range.end >= startOfDay(day)
}

/** Which day of the schedule `day` is (1-based) and how many calendar days it covers. */
export function getScheduleDaySpan(
  schedule: ScheduleTimes,
  day: Date
): { dayNumber: number; dayCount: number } {
  const range = firstAndLastInstant(schedule)
  if (!range) return { dayNumber: 1, dayCount: 1 }
  return {
    dayNumber: differenceInCalendarDays(day, range.start) + 1,
    dayCount: differenceInCalendarDays(range.end, range.start) + 1,
  }
}

export function isShorterThanDay({ startDatetime, endDatetime }: ScheduleTimes): boolean {
  return new Date(endDatetime).getTime() - new Date(startDatetime).getTime() < DAY_MS
}

function atTime(day: Date, time: string): Date {
  const parts = parseTimeParts(time)
  if (!parts) return day
  return set(startOfDay(day), parts)
}

/** An hour from the next half hour. Late in the evening that is already tomorrow. */
export function getDefaultRange(day: Date, now: Date = new Date()): DateRange {
  const time = getNextHalfHour(now)
  const start = atTime(day, time)
  const isPast = isSameDay(day, now) && start < now
  const range = getTimeRange(isPast ? addDays(day, 1) : day, time)
  return range ?? { start, end: start }
}

function moveStart({ start, end }: DateRange, next: Date): DateRange {
  return { start: next, end: addMilliseconds(next, end.getTime() - start.getTime()) }
}

export function withStartDate(range: DateRange, day: Date): DateRange {
  const next = addDays(range.start, differenceInCalendarDays(day, range.start))
  return moveStart(range, next)
}

export function withStartTime(range: DateRange, time: string): DateRange {
  return moveStart(range, atTime(range.start, time))
}

export function withEndDate(range: DateRange, day: Date): DateRange {
  return { ...range, end: addDays(range.end, differenceInCalendarDays(day, range.end)) }
}

export const DURATION_PRESET_MINUTES = [60, 120, 180] as const

export function getDurationMinutes(range: DateRange): number {
  return Math.round((range.end.getTime() - range.start.getTime()) / 60_000)
}

/** Sets the end to `minutes` after the start, crossing midnight naturally. */
export function withDurationMinutes(range: DateRange, minutes: number): DateRange {
  return { ...range, end: addMinutes(range.start, minutes) }
}

/** A schedule shorter than a day ends at the first such time after its start. */
export function withEndTime(range: DateRange, time: string): DateRange {
  if (range.end.getTime() - range.start.getTime() > DAY_MS) {
    return { ...range, end: atTime(range.end, time) }
  }
  const end = atTime(range.start, time)
  return { ...range, end: end > range.start ? end : addDays(end, 1) }
}

/**
 * The range to edit: an all-day schedule shows its last day instead of the exclusive end, and gets
 * daytime hours so that switching all-day off does not leave it at midnight.
 */
export function toEditableRange(schedule: ScheduleTimes & Pick<Schedule, 'isAllDay'>): DateRange {
  const start = new Date(schedule.startDatetime)
  const end = new Date(schedule.endDatetime)
  if (!schedule.isAllDay) return { start, end }
  return { start: atTime(start, '09:00'), end: atTime(addMilliseconds(end, -1), '10:00') }
}

/** The instants to store. Returns null when the end is before the start. */
export function toStoredRange(range: DateRange, isAllDay: boolean): DateRange | null {
  if (isAllDay) {
    const stored = { start: startOfDay(range.start), end: startOfDay(addDays(range.end, 1)) }
    return stored.end > stored.start ? stored : null
  }
  return range.end > range.start ? range : null
}
