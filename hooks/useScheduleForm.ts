import { useRef, useState } from 'react'
import { addHours, format } from 'date-fns'
import { Schedule, ScheduleColor } from '@/domain/schedule/entities/Schedule'
import { AttendeeForViewer } from '@/domain/schedule/utils/attendee'
import { getSeriesStart, isOccurrence, RecurrenceRule } from '@/domain/schedule/utils/recurrence'
import { getReminderScheduleId, toOfferedReminder } from '@/domain/schedule/utils/reminders'
import { sameScheduleColor } from '@/domain/schedule/utils/scheduleColor'
import {
  getDefaultRange,
  getDurationMinutes,
  withDurationMinutes,
  withEndDate,
  withEndTime,
  withStartDate,
  withStartTime,
} from '@/domain/schedule/utils/scheduleDate'
import { DateRange, Result } from '@/domain/shared/types'
import { reminderUseCase, scheduleUseCase } from '@/infrastructure/di/usecases'
import { attempt } from './attempt'
import { emptyFields, getSeriesZone, ScheduleFields, toChanges, toFields } from './scheduleFields'
import { useAuthStore } from './useAuthStore'
import { useCoupleStore } from './useCoupleStore'
import { useReminderStore } from './useReminderStore'
import type { ScheduleDraft } from './useScheduleDraftStore'
import { useScheduleRevision } from './useScheduleRevision'
import { showToast } from './useToast'

/** What an edit of a repeating schedule applies to. */
export type EditScope = 'occurrence' | 'series'

const TRY_LATER = '잠시 후 다시 시도해 주세요.'

const usesMore = ({ recurrence, isPrivate, color, notes }: ScheduleFields) =>
  recurrence !== null || isPrivate || color !== null || notes !== ''

/** State and save logic of the add/edit schedule sheet. */
export function useScheduleForm(selectedDate: Date) {
  const userId = useAuthStore((s) => s.user?.id)
  const coupleId = useCoupleStore((s) => s.couple?.id)

  const [isOpen, setIsOpen] = useState(false)
  /** The schedule or occurrence that was opened. */
  const [opened, setOpened] = useState<Schedule | null>(null)
  const [series, setSeries] = useState<Schedule | null>(null)
  const [scope, setScope] = useState<EditScope>('occurrence')
  const [fields, setFields] = useState(() => emptyFields(getDefaultRange(selectedDate)))
  const [pending, setPending] = useState<'save' | 'remove' | null>(null)
  const [error, setError] = useState<string | null>(null)
  /** Changes whenever the sheet opens or closes, so an answer for an earlier schedule is dropped. */
  const visit = useRef(0)

  const [showsMore, setShowsMore] = useState(false)

  const savedReminders = useReminderStore((s) => s.minutesById)
  const reminderError = useReminderStore((s) => s.error)
  /** Undefined until one is chosen here, so what loads late still shows. */
  const [chosenReminder, setChosenReminder] = useState<number | null>()
  const [isReminderBlocked, setIsReminderBlocked] = useState(false)

  const change = (changes: Partial<ScheduleFields>) =>
    setFields((prev) => ({ ...prev, ...changes }))
  const changeRange = (update: (range: DateRange) => DateRange) =>
    setFields((prev) => ({ ...prev, range: update(prev.range) }))

  const canChooseScope = opened !== null && isOccurrence(opened)
  const editsOccurrence = canChooseScope && scope === 'occurrence'
  const savedReminder = (opened && savedReminders?.get(getReminderScheduleId(opened))) ?? null
  const wantedReminder = chosenReminder === undefined ? savedReminder : chosenReminder
  const reminder = wantedReminder && toOfferedReminder(wantedReminder, fields.isAllDay)
  /** The stored schedule the form shows. */
  const editing = canChooseScope && scope === 'series' ? series : opened
  // The partner may have seen a shared schedule already, so it cannot become a secret afterwards.
  // A single occurrence is always as private as its series.
  const canChangePrivacy =
    !editsOccurrence &&
    (!editing || (editing.scheduleType !== 'SHARED' && editing.creatorId === userId))
  const owner = canChooseScope ? series : opened
  const canDelete = owner !== null && owner.creatorId === userId

  const show = (
    schedule: Schedule | null,
    range = getDefaultRange(selectedDate),
    draft?: ScheduleDraft
  ) => {
    visit.current += 1
    setOpened(schedule)
    setSeries(null)
    setScope('occurrence')
    const shown = schedule
      ? toFields(schedule, userId)
      : { ...emptyFields(range), ...draft }
    const hasReminder = schedule && savedReminders?.has(getReminderScheduleId(schedule))
    setFields(shown)
    setChosenReminder(undefined)
    setIsReminderBlocked(false)
    setShowsMore(usesMore(shown) || Boolean(hasReminder))
    setError(null)
    setIsOpen(true)
    if (hasReminder) void checkReminders()
  }

  const openEdit = (schedule: Schedule) => {
    show(schedule)
    if (isOccurrence(schedule)) void loadSeries(schedule)
  }

  const loadSeries = async (schedule: Schedule) => {
    const current = visit.current
    const loaded = await attempt(() => scheduleUseCase.getSeries(schedule), TRY_LATER)
    if (current !== visit.current) return
    if (loaded.error !== null) setError(`반복 일정을 불러오지 못했습니다: ${loaded.error}`)
    else setSeries(loaded.data)
  }

  const chooseScope = (next: EditScope) => {
    const target = next === 'series' ? series : opened
    if (!target || next === scope) return
    setScope(next)
    const shown = toFields(target, userId)
    setFields(shown)
    setShowsMore((open) => open || usesMore(shown))
    setError(null)
  }

  const chooseReminder = async (minutesBefore: number | null) => {
    setChosenReminder(minutesBefore)
    if (minutesBefore === null) setIsReminderBlocked(false)
    else await checkReminders()
  }

  /** Alerts may be off in the system settings, also since the reminder was set. */
  const checkReminders = async () => {
    const current = visit.current
    const { data: isAllowed } = await attempt(() => reminderUseCase.requestPermission(), TRY_LATER)
    if (current === visit.current) setIsReminderBlocked(!isAllowed)
  }

  /** Answers whether the reminder is stored as chosen. */
  const saveReminder = async (scheduleId: string): Promise<boolean> => {
    if (!userId || editsOccurrence || reminder === savedReminder) return true
    const { error: saveError } = await attempt(
      () => reminderUseCase.setReminder(userId, scheduleId, reminder),
      TRY_LATER
    )
    if (saveError === null) useReminderStore.getState().setReminder(scheduleId, reminder)
    return saveError === null
  }

  const close = () => {
    visit.current += 1
    setIsOpen(false)
    setOpened(null)
    setSeries(null)
    setError(null)
  }

  /** Runs a change, then closes the sheet or explains what went wrong. */
  const submit = async <T>(
    action: 'save' | 'remove',
    failure: string,
    request: () => Promise<Result<T>>,
    finish: (data: T) => Promise<string>
  ) => {
    const current = visit.current
    setPending(action)
    setError(null)
    const { data, error: requestError } = await attempt(request, TRY_LATER)
    if (requestError !== null) {
      setPending(null)
      if (current === visit.current) setError(`${failure}: ${requestError}`)
      else showToast(failure)
      return
    }
    const message = await finish(data)
    setPending(null)
    useScheduleRevision.getState().bump()
    // Somebody who closed the sheet meanwhile may be writing another schedule in it.
    if (current === visit.current) close()
    showToast(message)
  }

  const save = async () => {
    if (!fields.title.trim() || !userId || !coupleId || pending) return
    const { data: changes, error: invalid } = toChanges(fields, {
      userId,
      editing,
      editsOccurrence,
      canChangePrivacy,
    })
    if (invalid !== null) {
      setError(invalid)
      return
    }
    const finish = async ({ id }: Schedule) =>
      (await saveReminder(id)) ? '일정을 저장했어요' : '일정만 저장하고 알림은 저장하지 못했어요'
    if (!editing) {
      await submit(
        'save',
        '일정 등록에 실패했습니다',
        () =>
          scheduleUseCase.createSchedule({
            scheduleType: 'SHARED',
            ...changes,
            coupleId,
            creatorId: userId,
          }),
        finish
      )
      return
    }
    await submit(
      'save',
      '일정 수정에 실패했습니다',
      () =>
        editsOccurrence
          ? scheduleUseCase.updateOccurrence(editing, userId, changes)
          : scheduleUseCase.updateSchedule(editing.id, changes),
      finish
    )
  }

  const remove = async () => {
    if (!editing || !userId || !canDelete || pending) return
    await submit<unknown>(
      'remove',
      '일정 삭제에 실패했습니다',
      () =>
        editsOccurrence
          ? scheduleUseCase.cancelOccurrence(editing, userId)
          : scheduleUseCase.deleteSchedule(editing.id),
      async () => '일정을 삭제했어요'
    )
  }

  return {
    isOpen,
    openAdd: () => show(null),
    /** A new schedule of an hour, for a tap on the timetable. */
    openAddAt: (start: Date) => show(null, { start, end: addHours(start, 1) }),
    openAddWithDraft: (draft: ScheduleDraft, day = selectedDate) =>
      show(null, getDefaultRange(day), draft),
    openEdit,
    close,
    editing,
    /** Which part of a repeating schedule is edited. */
    scope,
    canChooseScope,
    /** False until the series has loaded. */
    canEditSeries: series !== null,
    chooseScope,
    title: fields.title,
    setTitle: (title: string) => change({ title }),
    location: fields.location,
    setLocation: (location: string) => change({ location }),
    notes: fields.notes,
    setNotes: (notes: string) => change({ notes }),
    attendee: fields.attendee,
    setAttendee: (attendee: AttendeeForViewer) => change({ attendee }),
    color: fields.color,
    /** Choosing the same one again takes it off. */
    toggleColor: (color: ScheduleColor) =>
      change({ color: sameScheduleColor(fields.color, color) ? null : color }),
    setColor: (color: ScheduleColor | null) => change({ color }),
    isPrivate: fields.isPrivate,
    canChangePrivacy,
    /** Repeating, hiding, the color and notes stay folded until they are asked for or already in use. */
    showsMore,
    showMore: () => setShowsMore(true),
    togglePrivate: () =>
      setFields((prev) => {
        const nextPrivate = !prev.isPrivate
        return {
          ...prev,
          isPrivate: nextPrivate,
          ...(nextPrivate && { attendee: 'ME' }),
        }
      }),
    /** What `ScheduleRangeFields` needs. */
    times: {
      isAllDay: fields.isAllDay,
      toggleAllDay: () => change({ isAllDay: !fields.isAllDay }),
      startDate: fields.range.start,
      setStartDate: (day: Date) => changeRange((range) => withStartDate(range, day)),
      endDate: fields.range.end,
      setEndDate: (day: Date) => changeRange((range) => withEndDate(range, day)),
      startTime: format(fields.range.start, 'HH:mm'),
      setStartTime: (time: string) => changeRange((range) => withStartTime(range, time)),
      endTime: format(fields.range.end, 'HH:mm'),
      setEndTime: (time: string) => changeRange((range) => withEndTime(range, time)),
      durationMinutes: getDurationMinutes(fields.range),
      setDuration: (minutes: number) =>
        changeRange((range) => withDurationMinutes(range, minutes)),
    },
    /** What the repeat fields need. Null while one occurrence is edited: only a series repeats. */
    repeat: editsOccurrence
      ? null
      : {
          rule: fields.recurrence,
          /** Days as the series counts them, which can be others than on this device. */
          start: getSeriesStart(fields.range.start, getSeriesZone(fields, editing)),
          setRule: (recurrence: RecurrenceRule | null) => change({ recurrence }),
          startDate: fields.range.start,
        },
    /**
     * Null while one occurrence is edited, which rings with its series, and while nobody knows what
     * is set already.
     */
    reminder:
      editsOccurrence || (editing !== null && savedReminders === null)
        ? null
        : {
            isAllDay: fields.isAllDay,
            minutesBefore: reminder,
            choose: chooseReminder,
            /** Chosen, but the phone does not let this app show alerts. */
            isBlocked: isReminderBlocked,
          },
    /** Shown where the reminder would be. */
    reminderError: !editsOccurrence && savedReminders === null ? reminderError : null,
    retryReminders: () => useScheduleRevision.getState().bump(),
    canSave: fields.title.trim().length > 0 && pending === null,
    save,
    canDelete,
    remove,
    /** Which of the two buttons is at work. */
    pending,
    error,
  }
}

export type ScheduleForm = ReturnType<typeof useScheduleForm>
