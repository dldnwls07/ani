import { RecurrenceRule } from '@/domain/schedule/utils/recurrence'

/** The repeat choices of the schedule form. */
export const RECURRENCE_OPTIONS = [
  { label: '안 함', frequency: null, interval: 1 },
  { label: '매일', frequency: 'DAILY', interval: 1 },
  { label: '매주', frequency: 'WEEKLY', interval: 1 },
  { label: '2주마다', frequency: 'WEEKLY', interval: 2 },
  { label: '매월', frequency: 'MONTHLY', interval: 1 },
  { label: '매년', frequency: 'YEARLY', interval: 1 },
] as const

const UNITS = { DAILY: '일', WEEKLY: '주', MONTHLY: '개월', YEARLY: '년' } as const

/** Sunday first, as `getDay` counts. */
export const WEEKDAY_LABELS = ['일', '월', '화', '수', '목', '금', '토'] as const

/** How often, without the days. This is the label of one of the options above, if it is one. */
export function getFrequencyLabel(rule: RecurrenceRule | null): string {
  const option = RECURRENCE_OPTIONS.find(({ frequency, interval }) =>
    rule ? frequency === rule.frequency && interval === rule.interval : frequency === null
  )
  if (option || !rule) return option?.label ?? ''
  return `${rule.interval}${UNITS[rule.frequency]}마다`
}

/** For example "둘째 토요일". */
export function getMonthWeekLabel(monthWeek: number, weekday: number): string {
  const week = monthWeek < 0 ? '마지막' : ['첫째', '둘째', '셋째', '넷째'][monthWeek - 1]
  return `${week} ${WEEKDAY_LABELS[weekday]}요일`
}

/** For example "매주 월·수·금" or "매월 둘째 토요일". */
export function getRecurrenceLabel(rule: RecurrenceRule | null): string {
  const frequency = getFrequencyLabel(rule)
  if (!rule || rule.weekdays.length === 0) return frequency
  const days =
    rule.monthWeek === null
      ? rule.weekdays.map((weekday) => WEEKDAY_LABELS[weekday]).join('·')
      : getMonthWeekLabel(rule.monthWeek, rule.weekdays[0])
  return `${frequency} ${days}`
}
