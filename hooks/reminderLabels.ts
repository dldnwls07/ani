import { REMINDER_MINUTES } from '@/domain/schedule/utils/reminders'

const TIMED_LABELS = {
  0: '시작할 때',
  10: '10분 전',
  30: '30분 전',
  60: '1시간 전',
  1440: '하루 전',
} as const
const ALL_DAY_LABELS = { 0: '당일 오전 9시', 1440: '전날 오전 9시' } as const

export function getReminderOptions(isAllDay: boolean): { value: number | null; label: string }[] {
  const offered = isAllDay
    ? REMINDER_MINUTES.allDay.map((value) => ({ value, label: ALL_DAY_LABELS[value] }))
    : REMINDER_MINUTES.timed.map((value) => ({ value, label: TIMED_LABELS[value] }))
  return [{ value: null, label: '안 함' }, ...offered]
}
