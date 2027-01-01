import { format } from 'date-fns'
import { Schedule } from '@/domain/schedule/entities/Schedule'
import { getScheduleDaySpan, isShorterThanDay } from '@/domain/schedule/utils/scheduleDate'

/** When the schedule takes place on `day`, for example "19:00 – 21:00" or "종일 · 2/3일". */
export function getScheduleTimeLabel(schedule: Schedule, day: Date): string {
  const { dayNumber, dayCount } = getScheduleDaySpan(schedule, day)
  const start = format(new Date(schedule.startDatetime), 'HH:mm')
  const end = format(new Date(schedule.endDatetime), 'HH:mm')
  if (dayCount === 1) return schedule.isAllDay ? '종일' : `${start} – ${end}`
  if (!schedule.isAllDay && isShorterThanDay(schedule)) return `${start} – 다음 날 ${end}`

  const position = `${dayNumber}/${dayCount}일`
  if (!schedule.isAllDay && dayNumber === 1) return `${start}부터 · ${position}`
  if (!schedule.isAllDay && dayNumber === dayCount) return `${end}까지 · ${position}`
  return `종일 · ${position}`
}

/** Fits the narrow time column in front of a title. */
export function getScheduleShortTime(schedule: Schedule, day: Date): string {
  if (schedule.isAllDay) return '종일'
  const { dayNumber } = getScheduleDaySpan(schedule, day)
  return dayNumber > 1 ? '이어짐' : format(new Date(schedule.startDatetime), 'HH:mm')
}

export function getScheduleOwnerLabel(schedule: Schedule, userId: string | undefined): string {
  if (schedule.scheduleType !== 'SHARED') return '나만 보기'
  return schedule.creatorId === userId ? '내가 추가' : '상대가 추가'
}
