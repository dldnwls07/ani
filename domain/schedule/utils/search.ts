// ============================================================
// What a search for schedules answers (Domain layer)
// ============================================================
import { addYears, max, startOfDay } from 'date-fns'
import { Schedule } from '@/domain/schedule/entities/Schedule'
import { expandSchedules } from './recurrence'

export interface ScheduleSearchResult {
  /** From today on, the next one first. */
  readonly upcoming: readonly Schedule[]
  /** The latest one first. */
  readonly past: readonly Schedule[]
}

/**
 * Turns stored rows that match into days to go to. A series answers once, with the day nearest to
 * now, for which every exception of the couple is needed.
 */
export function toSearchResult(
  matches: readonly Schedule[],
  exceptions: readonly Schedule[],
  now: Date
): ScheduleSearchResult {
  const today = startOfDay(now)
  const matched = new Set(matches.map(({ id }) => id))

  const getNearest = (series: Schedule): Schedule | undefined => {
    const stored = [series, ...exceptions.filter((item) => item.recurringScheduleId === series.id)]
    const first = new Date(series.startDatetime)
    // A changed day may no longer say what was searched for.
    const findBetween = (start: Date, end: Date) =>
      expandSchedules(stored, { start, end }).filter(({ id }) => matched.has(id))
    return findBetween(today, addYears(max([today, first]), 1))[0] ?? findBetween(first, today).at(-1)
  }

  const found = matches
    .filter(({ recurringScheduleId }) => !recurringScheduleId || !matched.has(recurringScheduleId))
    .flatMap((match) => (match.recurrenceRule ? (getNearest(match) ?? []) : match))
    .sort((a, b) => Date.parse(a.startDatetime) - Date.parse(b.startDatetime))
  const isPast = ({ startDatetime, endDatetime }: Schedule) =>
    new Date(startDatetime) < today && new Date(endDatetime) <= today
  return {
    upcoming: found.filter((schedule) => !isPast(schedule)),
    past: found.filter(isPast).reverse(),
  }
}
