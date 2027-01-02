// ============================================================
// Recurring schedules (Domain layer), after RFC 5545. A series carries the rule; an edited or
// cancelled occurrence is a schedule of its own that replaces one original day of the series.
// ============================================================
import { addMonths } from 'date-fns'
import { Schedule } from '@/domain/schedule/entities/Schedule'
import { formatLocalDate, parseLocalDateString } from '@/domain/shared/localDate'
import {
  fromWallClock,
  getDeviceTimeZone,
  shiftWallClock,
  toWallClock,
  WallClock,
} from '@/domain/shared/timeZone'
import { DateRange } from '@/domain/shared/types'

export type RecurrenceFrequency = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY'

export interface RecurrenceRule {
  readonly frequency: RecurrenceFrequency
  readonly interval: number
  /** Last day an occurrence may start on, YYYY-MM-DD. */
  readonly until: string | null
}

const RULE_PATTERN =
  /^FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY)(?:;INTERVAL=([1-9]\d?))?(?:;UNTIL=(\d{4})(\d{2})(\d{2}))?$/
const DEFAULT_MONTHS = 3
const DAY_MS = 24 * 60 * 60 * 1000

export function parseRecurrenceRule(value: string): RecurrenceRule | null {
  const match = RULE_PATTERN.exec(value)
  if (!match) return null
  const [, frequency, interval, year, month, day] = match
  const until = year ? `${year}-${month}-${day}` : null
  if (until && !parseLocalDateString(until)) return null
  return {
    frequency: frequency as RecurrenceFrequency,
    interval: interval ? Number(interval) : 1,
    until,
  }
}

/** Throws on a rule that could not be read back. */
export function formatRecurrenceRule({ frequency, interval, until }: RecurrenceRule): string {
  const value = [
    `FREQ=${frequency}`,
    ...(interval > 1 ? [`INTERVAL=${interval}`] : []),
    ...(until ? [`UNTIL=${until.replaceAll('-', '')}`] : []),
  ].join(';')
  if (!(interval >= 1) || !parseRecurrenceRule(value)) throw new RangeError(`Invalid rule: ${value}`)
  return value
}

/** The last day offered when a series gets one. */
export function getDefaultUntil(start: Date): string {
  return formatLocalDate(addMonths(start, DEFAULT_MONTHS))
}

const toDay = (wallClock: WallClock) => wallClock.toISOString().slice(0, 10)

/** The nth start of the series, or null when that month has no such day (RFC 5545 skips it). */
function getNthStart(
  first: WallClock,
  { frequency, interval }: RecurrenceRule,
  n: number
): WallClock | null {
  const step = n * interval
  const next = shiftWallClock(first, 0)
  if (frequency === 'DAILY' || frequency === 'WEEKLY') {
    next.setUTCDate(first.getUTCDate() + step * (frequency === 'WEEKLY' ? 7 : 1))
    return next
  }
  next.setUTCMonth(first.getUTCMonth() + step * (frequency === 'YEARLY' ? 12 : 1))
  return next.getUTCDate() === first.getUTCDate() ? next : null
}

/** A number of steps that is certainly not past `from`, so old series do not count from day one. */
function getFirstStep(
  first: WallClock,
  from: WallClock,
  { frequency, interval }: RecurrenceRule
): number {
  const longestDays = { DAILY: 1, WEEKLY: 7, MONTHLY: 31, YEARLY: 366 }[frequency] * interval
  return Math.max(0, Math.floor((from.getTime() - first.getTime()) / (longestDays * DAY_MS)) - 1)
}

const MAX_REPEATING_DAYS = 366

/** Whether a range is short enough to repeat. Its length bounds how many occurrences overlap a day. */
export function canRepeat({ start, end }: DateRange): boolean {
  const length = end.getTime() - start.getTime()
  return length >= 0 && length <= MAX_REPEATING_DAYS * DAY_MS
}

function expandSeries(series: Schedule, rule: RecurrenceRule, range: DateRange): Schedule[] {
  if (Number.isNaN(Date.parse(series.startDatetime)) || Number.isNaN(Date.parse(series.endDatetime))) {
    return []
  }
  // The partner's client can store any length. Shown once, such a series can still be deleted.
  if (!canRepeat({ start: new Date(series.startDatetime), end: new Date(series.endDatetime) })) {
    return [series]
  }
  // All-day schedules are plain calendar days, so they follow the viewer's own calendar.
  const timeZone = series.isAllDay ? getDeviceTimeZone() : (series.timeZone ?? getDeviceTimeZone())
  const first = toWallClock(new Date(series.startDatetime), timeZone)
  const duration = toWallClock(new Date(series.endDatetime), timeZone).getTime() - first.getTime()
  const from = shiftWallClock(toWallClock(range.start, timeZone), -duration)
  const to = toWallClock(range.end, timeZone)

  const occurrences: Schedule[] = []
  for (let n = getFirstStep(first, from, rule); ; n++) {
    const start = getNthStart(first, rule, n)
    if (!start) continue
    if (start >= to || (rule.until && toDay(start) > rule.until)) return occurrences
    if (start < from) continue
    occurrences.push({
      ...series,
      startDatetime: fromWallClock(start, timeZone).toISOString(),
      endDatetime: fromWallClock(shiftWallClock(start, duration), timeZone).toISOString(),
      originalDate: toDay(start),
    })
  }
}

/** Turns stored schedules into what happens in `range`: series unfolded, exceptions applied. */
export function expandSchedules(stored: readonly Schedule[], range: DateRange): Schedule[] {
  // Counting occurrences up to an invalid date would never end.
  if (Number.isNaN(range.start.getTime()) || Number.isNaN(range.end.getTime())) return []
  const replaced = new Set(
    stored
      .filter((s) => s.recurringScheduleId)
      .map((s) => `${s.recurringScheduleId}|${s.originalDate}`)
  )
  return stored
    .filter((schedule) => !schedule.isCancelled)
    .flatMap((schedule) => {
      const rule = schedule.recurrenceRule ? parseRecurrenceRule(schedule.recurrenceRule) : null
      if (!rule) return [schedule]
      return expandSeries(schedule, rule, range).filter(
        ({ id, originalDate }) => !replaced.has(`${id}|${originalDate}`)
      )
    })
    .filter(({ startDatetime, endDatetime }) => {
      const start = new Date(startDatetime)
      // Ends are exclusive, except that a schedule without a length is still somewhere.
      return start < range.end && (start >= range.start || new Date(endDatetime) > range.start)
    })
    .sort((a, b) => new Date(a.startDatetime).getTime() - new Date(b.startDatetime).getTime())
}

/** Whether this is one occurrence of a series, stored on its own or not. */
export function isOccurrence({ recurrenceRule, recurringScheduleId, originalDate }: Schedule) {
  return Boolean(originalDate && (recurrenceRule || recurringScheduleId))
}
