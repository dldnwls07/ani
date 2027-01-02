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
  /** How many occurrences there are, changed and cancelled ones included. Never next to `until`. */
  readonly count: number | null
  /** Sunday is 0. Several days of a WEEKLY rule, or none for the weekday it starts on. */
  readonly weekdays: readonly number[]
  /** Makes a MONTHLY rule follow its one weekday: 1 to 4, or -1 for the last one of the month. */
  readonly monthWeek: number | null
}

/** A rule that goes on for ever, on the day it starts on. */
export const createRule = (frequency: RecurrenceFrequency, interval = 1): RecurrenceRule => ({
  frequency,
  interval,
  until: null,
  count: null,
  weekdays: [],
  monthWeek: null,
})

const WEEKDAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA']
/** The database checks the same form. */
const RULE_PATTERN =
  /^FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY)(?:;INTERVAL=([1-9]\d?))?(?:;BYDAY=(-1|[1-4])?([A-Z]{2}(?:,[A-Z]{2})*))?(?:;UNTIL=(\d{4})(\d{2})(\d{2})|;COUNT=([1-9]\d{0,2}))?$/
export const MAX_COUNT = 999
const DEFAULT_MONTHS = 3
const DAY_MS = 24 * 60 * 60 * 1000

export function parseRecurrenceRule(value: string): RecurrenceRule | null {
  const match = RULE_PATTERN.exec(value)
  if (!match) return null
  const [, frequency, interval, monthWeek, days, year, month, day, count] = match
  const until = year ? `${year}-${month}-${day}` : null
  if (until && !parseLocalDateString(until)) return null

  const weekdays = days ? [...new Set(days.split(','))].map((name) => WEEKDAYS.indexOf(name)).sort() : []
  const fits = monthWeek
    ? frequency === 'MONTHLY' && weekdays.length === 1
    : frequency === 'WEEKLY' || weekdays.length === 0
  if (!fits || weekdays.includes(-1)) return null
  return {
    frequency: frequency as RecurrenceFrequency,
    interval: interval ? Number(interval) : 1,
    until,
    count: count ? Number(count) : null,
    weekdays,
    monthWeek: monthWeek ? Number(monthWeek) : null,
  }
}

/** Throws on a rule that could not be read back. */
export function formatRecurrenceRule(rule: RecurrenceRule): string {
  const { frequency, interval, until, count, weekdays, monthWeek } = rule
  const value = [
    `FREQ=${frequency}`,
    ...(interval > 1 ? [`INTERVAL=${interval}`] : []),
    ...(weekdays.length > 0
      ? [`BYDAY=${monthWeek ?? ''}${weekdays.map((weekday) => WEEKDAYS[weekday]).join()}`]
      : []),
    ...(until !== null ? [`UNTIL=${until.replaceAll('-', '')}`] : []),
    ...(count !== null ? [`COUNT=${count}`] : []),
  ].join(';')
  if (!(interval >= 1) || !parseRecurrenceRule(value)) throw new RangeError(`Invalid rule: ${value}`)
  return value
}

/** The last day offered when a series gets one. */
export function getDefaultUntil(start: Date): string {
  return formatLocalDate(addMonths(start, DEFAULT_MONTHS))
}

export interface SeriesStart {
  readonly weekday: number
  readonly dayOfMonth: number
  /** The values `monthWeek` can have for this day. The last Friday can be the fourth as well. */
  readonly monthWeeks: readonly number[]
}

/** What a rule can take from the day a series starts on, in the zone the series follows. */
export function getSeriesStart(instant: Date, timeZone: string): SeriesStart {
  const start = toWallClock(instant, timeZone)
  const dayOfMonth = start.getUTCDate()
  const isLast = shiftWallClock(start, 7 * DAY_MS).getUTCMonth() !== start.getUTCMonth()
  const week = Math.ceil(dayOfMonth / 7)
  return {
    weekday: start.getUTCDay(),
    dayOfMonth,
    // Most months have no fifth week, and a series would skip them.
    monthWeeks: [...(week <= 4 ? [week] : []), ...(isLast ? [-1] : [])],
  }
}

/** Keeps "the second Saturday" on the day the series starts on, also after that day changed. */
export function followStart(rule: RecurrenceRule, { weekday, monthWeeks }: SeriesStart): RecurrenceRule {
  if (rule.monthWeek === null) return rule
  const monthWeek = monthWeeks.includes(rule.monthWeek) ? rule.monthWeek : monthWeeks[0]
  return { ...rule, weekdays: [weekday], monthWeek }
}

const toDay = (wallClock: WallClock) => wallClock.toISOString().slice(0, 10)

/** The starts in the nth day, week, month or year of the series. Those before its first also count. */
function getStartsIn(first: WallClock, rule: RecurrenceRule, n: number): WallClock[] {
  const { frequency, interval, weekdays, monthWeek } = rule
  const step = n * interval
  const next = shiftWallClock(first, 0)
  if (frequency === 'DAILY') {
    next.setUTCDate(first.getUTCDate() + step)
    return [next]
  }
  if (frequency === 'WEEKLY') {
    // Weeks begin on Monday unless a rule says otherwise, which decides what "every 2 weeks" skips.
    const fromMonday = (weekday: number) => (weekday + 6) % 7
    const monday = step * 7 - fromMonday(first.getUTCDay())
    return (weekdays.length > 0 ? weekdays : [first.getUTCDay()])
      .map((weekday) => shiftWallClock(first, (monday + fromMonday(weekday)) * DAY_MS))
      .sort((a, b) => a.getTime() - b.getTime())
  }
  const months = step * (frequency === 'YEARLY' ? 12 : 1)
  if (monthWeek === null) {
    next.setUTCMonth(first.getUTCMonth() + months)
    // RFC 5545 skips a month without the day.
    return next.getUTCDate() === first.getUTCDate() ? [next] : []
  }
  // Counted from the 1st on, or from the 1st of the next month back.
  next.setUTCMonth(first.getUTCMonth() + months + (monthWeek < 0 ? 1 : 0), 1)
  const toWeekday = (weekdays[0] - next.getUTCDay() + 7) % 7
  next.setUTCDate(1 + toWeekday + (monthWeek < 0 ? monthWeek : monthWeek - 1) * 7)
  return [next]
}

/** A number of steps that is certainly not past `from`, so old series do not count from day one. */
function getFirstStep(
  first: WallClock,
  from: WallClock,
  { frequency, interval, count }: RecurrenceRule
): number {
  if (count !== null) return 0
  const longestDays = { DAILY: 1, WEEKLY: 7, MONTHLY: 31, YEARLY: 366 }[frequency] * interval
  return Math.max(0, Math.floor((from.getTime() - first.getTime()) / (longestDays * DAY_MS)) - 1)
}

/**
 * Makes the first occurrence and the rule agree, as RFC 5545 wants: a series that starts on another
 * weekday than it repeats on begins with the next one it does, and "the second Saturday" follows
 * the day it starts on.
 */
export function startSeries(
  range: DateRange,
  rule: RecurrenceRule,
  timeZone: string
): { range: DateRange; rule: RecurrenceRule } {
  if (rule.monthWeek !== null) {
    return { range, rule: followStart(rule, getSeriesStart(range.start, timeZone)) }
  }
  if (rule.weekdays.length === 0) return { range, rule }

  const start = toWallClock(range.start, timeZone)
  const duration = toWallClock(range.end, timeZone).getTime() - start.getTime()
  const first =
    [0, 1].flatMap((n) => getStartsIn(start, { ...rule, interval: 1 }, n)).find((day) => day >= start) ??
    start
  return {
    range: {
      start: fromWallClock(first, timeZone),
      end: fromWallClock(shiftWallClock(first, duration), timeZone),
    },
    // One weekday is what a rule without any means, which older versions of the app can read.
    rule: rule.weekdays.length === 1 ? { ...rule, weekdays: [] } : rule,
  }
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
  let total = 0
  for (let n = getFirstStep(first, from, rule); ; n++) {
    for (const start of getStartsIn(first, rule, n)) {
      if (start < first) continue
      total += 1
      const isOver = (rule.until && toDay(start) > rule.until) || (rule.count && total > rule.count)
      if (start >= to || isOver) return occurrences
      if (start < from) continue
      occurrences.push({
        ...series,
        startDatetime: fromWallClock(start, timeZone).toISOString(),
        endDatetime: fromWallClock(shiftWallClock(start, duration), timeZone).toISOString(),
        originalDate: toDay(start),
      })
    }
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

/** Occurrences of one series share its id. */
export function getScheduleKey({ id, originalDate }: Schedule): string {
  return `${id}-${originalDate ?? ''}`
}
