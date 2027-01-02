// ============================================================
// Anniversary rules (Domain layer). The first day together counts as day 1.
// ============================================================
import { addDays, addYears, differenceInCalendarDays, isSameDay, parseISO } from 'date-fns'
import { Anniversary } from '@/domain/couple/entities/Anniversary'

export interface UpcomingMilestone {
  readonly label: string
  /** Whole calendar days left. 0 means today. */
  readonly remainingDays: number
}

export function getDaysTogether(connectionDate: string, today: Date = new Date()): number {
  return differenceInCalendarDays(today, parseISO(connectionDate)) + 1
}

/** Titles of the couple milestones on `day`: the first day, every 100 days and every year. */
export function getMilestones(connectionDate: string, day: Date): string[] {
  const start = parseISO(connectionDate)
  const days = getDaysTogether(connectionDate, day)
  if (days < 1) return []
  if (days === 1) return ['만난 날']
  const years = day.getFullYear() - start.getFullYear()
  return [
    ...(days % 100 === 0 ? [`${days}일`] : []),
    ...(years > 0 && isSameDay(addYears(start, years), day) ? [`${years}주년`] : []),
  ]
}

/** A yearly February 29 falls on February 28 in other years, as people celebrate it. */
export function doesAnniversaryOccurOn(anniversary: Anniversary, day: Date): boolean {
  const first = parseISO(anniversary.date)
  if (isSameDay(first, day)) return true
  const years = day.getFullYear() - first.getFullYear()
  return anniversary.isRecurring && years > 0 && isSameDay(addYears(first, years), day)
}

export function getUpcomingMilestone(
  connectionDate: string,
  today: Date = new Date()
): UpcomingMilestone {
  const start = parseISO(connectionDate)
  const days = Math.max(getDaysTogether(connectionDate, today), 1)
  const hundreds = Math.ceil(days / 100) * 100
  const passedYears = Math.max(today.getFullYear() - start.getFullYear(), 1)
  const years =
    differenceInCalendarDays(addYears(start, passedYears), today) < 0
      ? passedYears + 1
      : passedYears

  const [next] = [
    { label: `${hundreds}일`, date: addDays(start, hundreds - 1) },
    { label: `${years}주년`, date: addYears(start, years) },
  ]
    .map(({ label, date }) => ({ label, remainingDays: differenceInCalendarDays(date, today) }))
    .sort((a, b) => a.remainingDays - b.remainingDays)
  return next
}
