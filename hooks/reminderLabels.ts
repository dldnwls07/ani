const AT_TIME = [
  { value: 0, label: '시작할 때' },
  { value: 10, label: '10분 전' },
  { value: 30, label: '30분 전' },
  { value: 60, label: '1시간 전' },
  { value: 1440, label: '하루 전' },
]
/** An all-day schedule counts from 9 in the morning. */
const ALL_DAY = [
  { value: 0, label: '당일 오전 9시' },
  { value: 1440, label: '전날 오전 9시' },
]

export function getReminderOptions(isAllDay: boolean) {
  return [{ value: null, label: '안 함' }, ...(isAllDay ? ALL_DAY : AT_TIME)]
}

/** The choice closest to `minutes` that the schedule offers, also after all-day was switched. */
export function toOfferedReminder(minutes: number | null, isAllDay: boolean): number | null {
  if (minutes === null) return null
  return (isAllDay ? ALL_DAY : AT_TIME).findLast(({ value }) => value <= minutes)?.value ?? null
}
