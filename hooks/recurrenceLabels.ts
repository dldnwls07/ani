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

export function getRecurrenceLabel(rule: RecurrenceRule | null): string {
  const option = RECURRENCE_OPTIONS.find(({ frequency, interval }) =>
    rule ? frequency === rule.frequency && interval === rule.interval : frequency === null
  )
  if (option || !rule) return option?.label ?? ''
  return `${rule.interval}${UNITS[rule.frequency]}마다`
}
