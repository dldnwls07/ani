import { NewSchedule, Schedule, ScheduleColor, ScheduleUpdate } from '@/domain/schedule/entities/Schedule'
import {
  AttendeeForViewer,
  getAttendeeForViewer,
  toStoredAttendee,
} from '@/domain/schedule/utils/attendee'
import {
  canRepeat,
  formatRecurrenceRule,
  parseRecurrenceRule,
  RecurrenceRule,
} from '@/domain/schedule/utils/recurrence'
import {
  toEditableRange,
  toStoredRange,
} from '@/domain/schedule/utils/scheduleDate'
import { formatLocalDate, isLocalDateString } from '@/domain/shared/localDate'
import { getDeviceTimeZone } from '@/domain/shared/timeZone'
import { DateRange, Result, UUID } from '@/domain/shared/types'

/** What the schedule form shows, as opposed to what is stored. */
export interface ScheduleFields {
  readonly title: string
  readonly location: string
  readonly notes: string
  readonly isAllDay: boolean
  readonly isPrivate: boolean
  readonly range: DateRange
  /** Null on older schedules until somebody chooses. */
  readonly attendee: AttendeeForViewer | null
  readonly color: ScheduleColor | null
  readonly recurrence: RecurrenceRule | null
}

export const emptyFields = (range: DateRange): ScheduleFields => ({
  title: '',
  location: '',
  notes: '',
  isAllDay: false,
  isPrivate: false,
  range,
  attendee: 'BOTH',
  color: null,
  recurrence: null,
})

export const toFields = (schedule: Schedule, userId: UUID | undefined): ScheduleFields => ({
  title: schedule.title,
  location: schedule.locationData?.name ?? '',
  notes: schedule.description ?? '',
  isAllDay: schedule.isAllDay,
  isPrivate: schedule.scheduleType !== 'SHARED',
  range: toEditableRange(schedule),
  attendee: getAttendeeForViewer(schedule, userId),
  color: schedule.color ?? null,
  recurrence: schedule.recurrenceRule ? parseRecurrenceRule(schedule.recurrenceRule) : null,
})

export interface EditContext {
  userId: UUID
  /** The stored schedule being changed. Null for a new one. */
  editing: Schedule | null
  /** Only this day of a series changes. */
  editsOccurrence: boolean
  canChangePrivacy: boolean
}

/** A schedule that is hidden in another way than PRIVATE stays hidden that way. */
function toScheduleType(isPrivate: boolean, editing: Schedule | null): Schedule['scheduleType'] {
  if (!isPrivate) return 'SHARED'
  return editing && editing.scheduleType !== 'SHARED' ? editing.scheduleType : 'PRIVATE'
}

/** Checks the fields and turns them into what is saved. */
export function toChanges(
  fields: ScheduleFields,
  { userId, editing, editsOccurrence, canChangePrivacy }: EditContext
): Result<ScheduleUpdate & Pick<NewSchedule, 'title' | 'startDatetime' | 'endDatetime' | 'isAllDay'>> {
  const { range, recurrence, isAllDay, isPrivate, attendee } = fields
  const stored = toStoredRange(range, isAllDay)
  if (!stored) {
    return { data: null, error: '종료가 시작보다 빠릅니다. 날짜와 시간을 확인해 주세요.' }
  }
  if (recurrence && !canRepeat(stored)) {
    return { data: null, error: '1년이 넘는 일정은 반복할 수 없습니다.' }
  }
  if (recurrence?.until && !isLocalDateString(recurrence.until)) {
    return { data: null, error: '반복 종료일을 다시 확인해 주세요.' }
  }
  if (recurrence?.until && recurrence.until < formatLocalDate(range.start)) {
    return { data: null, error: '반복 종료일이 시작일보다 빠릅니다.' }
  }

  // A series keeps the clock of its zone unless its times were chosen again on this device.
  const keepsTimes =
    editing?.timeZone &&
    Date.parse(editing.startDatetime) === stored.start.getTime() &&
    Date.parse(editing.endDatetime) === stored.end.getTime()
  // The partner's edit of one occurrence becomes a schedule of their own.
  const isCreator =
    !editing || editing.creatorId === userId || (editsOccurrence && !editing.recurringScheduleId)

  return {
    data: {
      title: fields.title.trim(),
      description: fields.notes.trim(),
      startDatetime: stored.start.toISOString(),
      endDatetime: stored.end.toISOString(),
      isAllDay,
      locationData: fields.location.trim() ? { name: fields.location.trim() } : null,
      attendee: attendee && toStoredAttendee(attendee, isCreator),
      color: fields.color,
      ...(!keepsTimes && { timeZone: getDeviceTimeZone() }),
      ...(!editsOccurrence && { recurrenceRule: recurrence && formatRecurrenceRule(recurrence) }),
      ...(canChangePrivacy && { scheduleType: toScheduleType(isPrivate, editing) }),
    },
    error: null,
  }
}
