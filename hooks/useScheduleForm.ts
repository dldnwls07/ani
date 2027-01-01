import { useState } from 'react'
import { format } from 'date-fns'
import { Schedule } from '@/domain/schedule/entities/Schedule'
import {
  AttendeeForViewer,
  getAttendeeForViewer,
  toStoredAttendee,
} from '@/domain/schedule/utils/attendee'
import {
  canRepeat,
  formatRecurrenceRule,
  isOccurrence,
  parseRecurrenceRule,
  RecurrenceRule,
} from '@/domain/schedule/utils/recurrence'
import {
  getDefaultRange,
  toEditableRange,
  toStoredRange,
  withEndDate,
  withEndTime,
  withStartDate,
  withStartTime,
} from '@/domain/schedule/utils/scheduleDate'
import { getDeviceTimeZone } from '@/domain/shared/timeZone'
import { DateRange } from '@/domain/shared/types'
import { scheduleUseCase } from '@/infrastructure/di/usecases'
import { useAuthStore } from './useAuthStore'
import { useCoupleStore } from './useCoupleStore'
import { useScheduleRevision } from './useScheduleRevision'
import { showToast } from './useToast'

/** What an edit of a repeating schedule applies to. */
export type EditScope = 'occurrence' | 'series'

interface Fields {
  title: string
  location: string
  notes: string
  isAllDay: boolean
  isPrivate: boolean
  range: DateRange
  /** Null on older schedules until somebody chooses. */
  attendee: AttendeeForViewer | null
  recurrence: RecurrenceRule | null
}

const emptyFields = (day: Date): Fields => ({
  title: '',
  location: '',
  notes: '',
  isAllDay: false,
  isPrivate: false,
  range: getDefaultRange(day),
  attendee: 'BOTH',
  recurrence: null,
})

const toFields = (schedule: Schedule, userId: string | undefined): Fields => ({
  title: schedule.title,
  location: schedule.locationData?.name ?? '',
  notes: schedule.description ?? '',
  isAllDay: schedule.isAllDay,
  isPrivate: schedule.scheduleType !== 'SHARED',
  range: toEditableRange(schedule),
  attendee: getAttendeeForViewer(schedule, userId),
  recurrence: schedule.recurrenceRule ? parseRecurrenceRule(schedule.recurrenceRule) : null,
})

/** State and save logic of the add/edit schedule sheet. */
export function useScheduleForm(selectedDate: Date) {
  const user = useAuthStore((s) => s.user)
  const couple = useCoupleStore((s) => s.couple)

  const [isOpen, setIsOpen] = useState(false)
  /** The schedule or occurrence that was opened. */
  const [opened, setOpened] = useState<Schedule | null>(null)
  const [loadedSeries, setLoadedSeries] = useState<Schedule | null>(null)
  const [scope, setScope] = useState<EditScope>('occurrence')
  const [fields, setFields] = useState(() => emptyFields(selectedDate))
  const [pending, setPending] = useState<'save' | 'remove' | null>(null)
  const [error, setError] = useState<string | null>(null)

  // An answer for a schedule that was opened before this one is not used.
  const seriesId = opened?.recurringScheduleId ?? opened?.id
  const series = loadedSeries?.id === seriesId ? loadedSeries : null

  const change = (changes: Partial<Fields>) => setFields((prev) => ({ ...prev, ...changes }))
  const changeRange = (update: (range: DateRange) => DateRange) =>
    setFields((prev) => ({ ...prev, range: update(prev.range) }))

  const canChooseScope = opened !== null && isOccurrence(opened)
  const editsOccurrence = canChooseScope && scope === 'occurrence'
  /** The stored schedule the form shows. */
  const editing = canChooseScope && scope === 'series' ? series : opened
  // The partner may have seen a shared schedule already, so it cannot become a secret afterwards.
  // A single occurrence is always as private as its series.
  const canChangePrivacy =
    !editsOccurrence &&
    (!editing || (editing.scheduleType !== 'SHARED' && editing.creatorId === user?.id))
  const owner = canChooseScope ? series : opened
  const canDelete = owner !== null && owner.creatorId === user?.id

  const openAdd = () => {
    setOpened(null)
    setLoadedSeries(null)
    setFields(emptyFields(selectedDate))
    setError(null)
    setIsOpen(true)
  }

  const openEdit = (schedule: Schedule) => {
    setOpened(schedule)
    setLoadedSeries(null)
    setScope('occurrence')
    setFields(toFields(schedule, user?.id))
    setError(null)
    setIsOpen(true)
    if (!isOccurrence(schedule)) return
    void scheduleUseCase.getSeries(schedule).then(({ data, error: loadError }) => {
      if (data) setLoadedSeries(data)
      else setError(`반복 일정을 불러오지 못했습니다: ${loadError}`)
    })
  }

  const chooseScope = (next: EditScope) => {
    const target = next === 'series' ? series : opened
    if (!target || next === scope) return
    setScope(next)
    setFields(toFields(target, user?.id))
    setError(null)
  }

  const close = () => {
    setIsOpen(false)
    setOpened(null)
    setLoadedSeries(null)
    setError(null)
  }

  /** Runs a change, then closes the sheet or explains what went wrong. */
  const submit = async (
    action: 'save' | 'remove',
    failure: string,
    request: () => Promise<{ error: string | null }>
  ) => {
    setPending(action)
    setError(null)
    try {
      const { error: requestError } = await request()
      if (requestError) {
        setError(`${failure}: ${requestError}`)
        return
      }
      useScheduleRevision.getState().bump()
      close()
      showToast(action === 'save' ? '일정을 저장했어요' : '일정을 삭제했어요')
    } catch (err) {
      setError(err instanceof Error ? err.message : failure)
    } finally {
      setPending(null)
    }
  }

  const save = async () => {
    const { range, recurrence, isAllDay, isPrivate, attendee } = fields
    if (!fields.title.trim() || !user || !couple || pending) return
    const stored = toStoredRange(range, isAllDay)
    if (!stored) {
      setError('종료가 시작보다 빠릅니다. 날짜와 시간을 확인해 주세요.')
      return
    }
    if (recurrence && !canRepeat(stored)) {
      setError('1년이 넘는 일정은 반복할 수 없습니다.')
      return
    }
    if (recurrence?.until && recurrence.until < format(range.start, 'yyyy-MM-dd')) {
      setError('반복 종료일이 시작일보다 빠릅니다.')
      return
    }

    const startDatetime = stored.start.toISOString()
    const endDatetime = stored.end.toISOString()
    // A series keeps the clock of its zone unless its times were chosen again on this device.
    const keepsTimes =
      editing?.timeZone &&
      Date.parse(editing.startDatetime) === stored.start.getTime() &&
      Date.parse(editing.endDatetime) === stored.end.getTime()
    // The partner's edit of one occurrence becomes a schedule of their own.
    const isCreator =
      !editing || editing.creatorId === user.id || (editsOccurrence && !editing.recurringScheduleId)
    const changes = {
      title: fields.title.trim(),
      description: fields.notes.trim(),
      startDatetime,
      endDatetime,
      isAllDay,
      locationData: fields.location.trim() ? { name: fields.location.trim() } : null,
      attendee: attendee && toStoredAttendee(attendee, isCreator),
      ...(!keepsTimes && { timeZone: getDeviceTimeZone() }),
      ...(!editsOccurrence && {
        recurrenceRule: recurrence && formatRecurrenceRule(recurrence),
      }),
      ...(canChangePrivacy && ({ scheduleType: isPrivate ? 'PRIVATE' : 'SHARED' } as const)),
    }

    await submit('save', `일정 ${editing ? '수정' : '등록'}에 실패했습니다`, () => {
      if (!editing) {
        return scheduleUseCase.createSchedule({
          scheduleType: 'SHARED',
          ...changes,
          coupleId: couple.id,
          creatorId: user.id,
        })
      }
      return editsOccurrence
        ? scheduleUseCase.updateOccurrence(editing, user.id, changes)
        : scheduleUseCase.updateSchedule(editing.id, changes)
    })
  }

  const remove = async () => {
    if (!editing || !user || !canDelete || pending) return
    await submit('remove', '일정 삭제에 실패했습니다', () =>
      editsOccurrence
        ? scheduleUseCase.cancelOccurrence(editing, user.id)
        : scheduleUseCase.deleteSchedule(editing.id)
    )
  }

  return {
    ...fields,
    isOpen,
    editing,
    scope,
    canChooseScope,
    /** False until the series has loaded. */
    canEditSeries: series !== null,
    canChangeRecurrence: !editsOccurrence,
    canChangePrivacy,
    canDelete,
    startDate: fields.range.start,
    endDate: fields.range.end,
    startTime: format(fields.range.start, 'HH:mm'),
    endTime: format(fields.range.end, 'HH:mm'),
    /** Which of the two buttons is at work. */
    pending,
    error,
    setTitle: (title: string) => change({ title }),
    setLocation: (location: string) => change({ location }),
    setNotes: (notes: string) => change({ notes }),
    setAttendee: (attendee: AttendeeForViewer) => change({ attendee }),
    setRecurrence: (recurrence: RecurrenceRule | null) => change({ recurrence }),
    setStartDate: (day: Date) => changeRange((range) => withStartDate(range, day)),
    setEndDate: (day: Date) => changeRange((range) => withEndDate(range, day)),
    setStartTime: (time: string) => changeRange((range) => withStartTime(range, time)),
    setEndTime: (time: string) => changeRange((range) => withEndTime(range, time)),
    toggleAllDay: () => change({ isAllDay: !fields.isAllDay }),
    togglePrivate: () => change({ isPrivate: !fields.isPrivate }),
    chooseScope,
    openAdd,
    openEdit,
    close,
    save,
    remove,
  }
}
