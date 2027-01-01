// ============================================================
// Anniversary rules (Domain layer). The first day together counts as day 1.
// ============================================================
import { addDays, addYears, differenceInCalendarDays, parseISO } from 'date-fns'

export interface Anniversary {
  date: Date
  title: string
}

export interface UpcomingMilestone {
  label: string
  /** Whole calendar days left. 0 means today. */
  remainingDays: number
}

export function getDaysTogether(connectionDate: string, today: Date = new Date()): number {
  return differenceInCalendarDays(today, parseISO(connectionDate)) + 1
}

export function listAnniversaries(connectionDate: string): Anniversary[] {
  const start = parseISO(connectionDate)
  const steps = Array.from({ length: 10 }, (_, i) => i + 1)
  return [
    { date: start, title: '만난 날' },
    ...steps.map((n) => ({ date: addDays(start, n * 100 - 1), title: `${n * 100}일` })),
    ...steps.map((n) => ({ date: addYears(start, n), title: `${n}주년` })),
  ]
}

export function getUpcomingMilestone(
  connectionDate: string,
  today: Date = new Date()
): UpcomingMilestone | null {
  const [next] = listAnniversaries(connectionDate)
    .slice(1)
    .map(({ date, title }) => ({
      label: title,
      remainingDays: differenceInCalendarDays(date, today),
    }))
    .filter(({ remainingDays }) => remainingDays >= 0)
    .sort((a, b) => a.remainingDays - b.remainingDays)
  return next ?? null
}
