import { format } from 'date-fns'
import { PresetScheduleColor, Schedule, ScheduleType } from '@/domain/schedule/entities/Schedule'
import {
  AttendeeFilter,
  getScheduleOwner,
} from '@/domain/schedule/utils/attendee'
import { parseRecurrenceRule } from '@/domain/schedule/utils/recurrence'
import { isPresetScheduleColor } from '@/domain/schedule/utils/scheduleColor'
import { getScheduleDaySpan, isShorterThanDay } from '@/domain/schedule/utils/scheduleDate'
import { getRecurrenceLabel } from './recurrenceLabels'
import type { EditScope } from './useScheduleForm'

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

/** The end of a timed schedule that starts and ends on `day`. */
export function getScheduleEndTime(schedule: Schedule, day: Date): string | null {
  if (schedule.isAllDay || getScheduleDaySpan(schedule, day).dayCount > 1) return null
  return format(new Date(schedule.endDatetime), 'HH:mm')
}

/** Fits the narrow time column in front of a title. */
export function getScheduleShortTime(schedule: Schedule, day: Date): string {
  if (schedule.isAllDay) return '종일'
  const { dayNumber } = getScheduleDaySpan(schedule, day)
  return dayNumber > 1 ? '이어짐' : format(new Date(schedule.startDatetime), 'HH:mm')
}

/** What a row has to say under its title, beyond the time column. */
export function getScheduleExtraTime(schedule: Schedule, day: Date): string | null {
  if (getScheduleEndTime(schedule, day)) return null
  const short = getScheduleShortTime(schedule, day)
  const full = getScheduleTimeLabel(schedule, day)
  return full === short ? null : full.replace(`${short} · `, '')
}

export const ATTENDEE_LABELS = { ME: '나', PARTNER: '상대', BOTH: '함께' } as const

export const ATTENDEE_FILTER_LABELS: Record<AttendeeFilter, string> = {
  ALL: '전체',
  ...ATTENDEE_LABELS,
}

export { getScheduleOwner }

/** Choices for who a schedule is for. */
export const ATTENDEE_OPTIONS = (['BOTH', 'ME', 'PARTNER'] as const).map((value) => ({
  value,
  label: ATTENDEE_LABELS[value],
}))

export const COLOR_LABELS: Record<PresetScheduleColor, string> = {
  ORANGE: '주황',
  YELLOW: '노랑',
  GREEN: '초록',
  BLUE: '파랑',
  PURPLE: '보라',
  PINK: '분홍',
}

/** Says the chosen color for screen readers. */
export function getColorLabel({ color }: Schedule): string | null {
  if (!color) return null
  if (isPresetScheduleColor(color)) return `${COLOR_LABELS[color]} 표시`
  return `${color} 색상`
}

/** The words for changing one occurrence or the whole series. */
export const EDIT_SCOPE_OPTIONS = [
  { value: 'occurrence', label: '이 일정만' },
  { value: 'series', label: '모든 반복' },
] as const

/** `scope` is null for a schedule that does not repeat. */
export function getDeleteLabel(scope: EditScope | null): string {
  const option = EDIT_SCOPE_OPTIONS.find(({ value }) => value === scope)
  return option ? `${option.label} 삭제` : '일정 삭제'
}

/** What the viewer is told about who else can see it. A new type has to be decided on here. */
export function getPrivacyLabel(scheduleType: ScheduleType): string | null {
  switch (scheduleType) {
    case 'SHARED':
      return null
    case 'PRIVATE':
    case 'HIDDEN':
      return '나만 보기'
    default:
      return scheduleType satisfies never
  }
}

/** Marks a schedule that repeats, for example "매주 반복". */
export function getScheduleRecurrenceLabel(schedule: Schedule): string | null {
  if (schedule.recurringScheduleId) return '반복 중 이 일정만 변경됨'
  const rule = schedule.recurrenceRule ? parseRecurrenceRule(schedule.recurrenceRule) : null
  return rule && `${getRecurrenceLabel(rule)} 반복`
}
