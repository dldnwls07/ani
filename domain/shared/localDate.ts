// ============================================================
// Local calendar date and clock helpers (Domain layer)
// ============================================================
import { format } from 'date-fns'

/** The local calendar day as YYYY-MM-DD, the counterpart of `parseLocalDateString`. */
export function formatLocalDate(date: Date): string {
  return format(date, 'yyyy-MM-dd')
}

/** Parses YYYY-MM-DD as local midnight. Returns null for impossible dates such as 2026-02-30. */
export function parseLocalDateString(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(year, month - 1, day, 0, 0, 0, 0)
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return null
  }
  return date
}

/** Whether `value`, from outside the app, is a real day written as YYYY-MM-DD. */
export function isLocalDateString(value: unknown): value is string {
  return typeof value === 'string' && parseLocalDateString(value) !== null
}

export function parseTimeParts(time: string): { hours: number; minutes: number } | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time.trim())
  if (!match) return null
  const hours = Number(match[1])
  const minutes = Number(match[2])
  if (hours > 23 || minutes > 59) return null
  return { hours, minutes }
}

export function formatClock(hours: number, minutes: number): string {
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`
}

export function getNextHalfHour(now: Date = new Date()): string {
  return now.getMinutes() < 30
    ? formatClock(now.getHours(), 30)
    : formatClock((now.getHours() + 1) % 24, 0)
}

/** Hours 00 to 23 and minutes 00 to 55 in 5-minute steps. */
export const HOUR_OPTIONS: readonly string[] = Array.from({ length: 24 }, (_, hour) =>
  String(hour).padStart(2, '0')
)
export const FIVE_MINUTE_OPTIONS: readonly string[] = Array.from({ length: 12 }, (_, step) =>
  String(step * 5).padStart(2, '0')
)

/** Start and end on `day`. Without a usable end time it lasts an hour; an earlier end is the next day. */
export function getTimeRange(
  day: Date,
  startTime: string,
  endTime?: string
): { start: Date; end: Date } | null {
  const startParts = parseTimeParts(startTime)
  if (!startParts) return null
  const start = new Date(day)
  start.setHours(startParts.hours, startParts.minutes, 0, 0)

  const endParts = endTime ? parseTimeParts(endTime) : null
  const end = new Date(start)
  if (endParts) {
    end.setHours(endParts.hours, endParts.minutes, 0, 0)
    if (end <= start) end.setDate(end.getDate() + 1)
  } else {
    end.setHours(end.getHours() + 1)
  }
  return { start, end }
}
