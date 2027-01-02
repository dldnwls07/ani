import { NewSchedule, Schedule, ScheduleColor, ScheduleUpdate } from '@/domain/schedule/entities/Schedule'
import {
  AttendeeForViewer,
  getAttendeeForViewer,
  toStoredAttendee,
} from '@/domain/schedule/utils/attendee'
import {
  canRepeat,
  formatRecurrenceRule,
  MAX_COUNT,
  parseRecurrenceRule,
  RecurrenceRule,
  startSeries,
} from '@/domain/schedule/utils/recurrence'
import {
  isValidScheduleColor,
  normalizeHexColor,
  isPresetScheduleColor,
} from '@/domain/schedule/utils/scheduleColor'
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

/** The zone a series follows once it is saved: its own, unless its times were chosen again here. */
export function getSeriesZone(
  { range, isAllDay }: Pick<ScheduleFields, 'range' | 'isAllDay'>,
  editing: Schedule | null
): string {
  const stored = toStoredRange(range, isAllDay)
  const keepsTimes =
    !isAllDay &&
    Date.parse(editing?.startDatetime ?? '') === stored?.start.getTime() &&
    Date.parse(editing?.endDatetime ?? '') === stored?.end.getTime()
  return (keepsTimes && editing?.timeZone) || getDeviceTimeZone()
}

/** Checks the fields and turns them into what is saved. */
export function toChanges(
  fields: ScheduleFields,
  { userId, editing, editsOccurrence, canChangePrivacy }: EditContext
): Result<ScheduleUpdate & Pick<NewSchedule, 'title' | 'startDatetime' | 'endDatetime' | 'isAllDay'>> {
  const { range, isAllDay, isPrivate, attendee } = fields
  // One day of a series carries its rule along, but does not have to keep to it.
  const recurrence = editsOccurrence ? null : fields.recurrence
  const chosen = toStoredRange(range, isAllDay)
  if (!chosen) {
    return { data: null, error: '종료가 시작보다 빠릅니다. 날짜와 시간을 확인해 주세요.' }
  }
  if (recurrence && !canRepeat(chosen)) {
    return { data: null, error: '1년이 넘는 일정은 반복할 수 없습니다.' }
  }
  if (recurrence?.until && !isLocalDateString(recurrence.until)) {
    return { data: null, error: '반복 종료일을 다시 확인해 주세요.' }
  }
  if (recurrence && recurrence.count !== null && !(recurrence.count >= 1 && recurrence.count <= MAX_COUNT)) {
    return { data: null, error: `반복 횟수는 1부터 ${MAX_COUNT}까지 적을 수 있습니다.` }
  }

  const timeZone = getSeriesZone(fields, editing)
  const series = recurrence && startSeries(chosen, recurrence, timeZone)
  const stored = series?.range ?? chosen
  if (series?.rule.until && series.rule.until < formatLocalDate(stored.start)) {
    return { data: null, error: '반복 종료일이 시작일보다 빠릅니다.' }
  }
  // The partner's edit of one occurrence becomes a schedule of their own.
  const isCreator =
    !editing || editing.creatorId === userId || (editsOccurrence && !editing.recurringScheduleId)

  const nextScheduleType = canChangePrivacy ? toScheduleType(isPrivate, editing) : undefined
  const storedAttendee =
    nextScheduleType === 'PRIVATE'
      ? 'CREATOR'
      : attendee && toStoredAttendee(attendee, isCreator)

  const normalizedColor =
    fields.color === null
      ? null
      : isPresetScheduleColor(fields.color)
        ? fields.color
        : normalizeHexColor(fields.color)
  if (fields.color !== null && !isValidScheduleColor(normalizedColor)) {
    return { data: null, error: '올바른 색상 코드(#RRGGBB)를 입력해 주세요.' }
  }

  return {
    data: {
      title: fields.title.trim(),
      description: fields.notes.trim(),
      startDatetime: stored.start.toISOString(),
      endDatetime: stored.end.toISOString(),
      isAllDay,
      locationData: fields.location.trim() ? { name: fields.location.trim() } : null,
      attendee: storedAttendee,
      color: normalizedColor,
      timeZone,
      ...(!editsOccurrence && { recurrenceRule: series && formatRecurrenceRule(series.rule) }),
      ...(nextScheduleType !== undefined && { scheduleType: nextScheduleType }),
    },
    error: null,
  }
}
