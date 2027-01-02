// ============================================================
// Free time of a day, in minutes since its midnight (Domain layer)
// ============================================================
import type { CourseTimeSlot } from '@/domain/course/entities/CourseAnswers'
import { parseTimeParts } from '@/domain/shared/localDate'

export interface MinuteRange {
  readonly start: number
  readonly end: number
}

/** Shorter gaps are too tight to go somewhere. */
export const MIN_FREE_MINUTES = 60

const SLOT_RANGES: Record<CourseTimeSlot, MinuteRange> = {
  ALL_DAY: { start: 11 * 60, end: 22 * 60 },
  AFTERNOON: { start: 12 * 60, end: 18 * 60 },
  EVENING: { start: 17 * 60, end: 22 * 60 },
}

export function toMinutes(time: string): number | null {
  const parts = parseTimeParts(time)
  return parts && parts.hours * 60 + parts.minutes
}

export function formatMinutes(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}

/** What is left of the chosen part of the day. `earliest` is the current time when it is today. */
export function getFreeRanges(
  slot: CourseTimeSlot | null,
  busy: readonly MinuteRange[],
  earliest = 0
): MinuteRange[] {
  const window = SLOT_RANGES[slot ?? 'ALL_DAY']
  const free: MinuteRange[] = []
  let cursor = Math.max(window.start, earliest)
  for (const { start, end } of [...busy].sort((a, b) => a.start - b.start)) {
    if (start >= window.end) break
    if (start > cursor) free.push({ start: cursor, end: start })
    cursor = Math.max(cursor, end)
  }
  if (cursor < window.end) free.push({ start: cursor, end: window.end })
  return free.filter(({ start, end }) => end - start >= MIN_FREE_MINUTES)
}
