import { useState } from 'react'
import { format } from 'date-fns'
import { Schedule } from '@/domain/schedule/entities/Schedule'
import {
  getDefaultRange,
  toStoredRange,
  withEndDate,
  withEndTime,
  withStartDate,
  withStartTime,
} from '@/domain/schedule/utils/scheduleDate'
import { scheduleUseCase } from '@/infrastructure/di/usecases'
import { useAuthStore } from './useAuthStore'
import { useCoupleStore } from './useCoupleStore'
import { useScheduleRevision } from './useScheduleRevision'

/** State and save logic of the add/edit schedule sheet. */
export function useScheduleForm(selectedDate: Date) {
  const user = useAuthStore((s) => s.user)
  const couple = useCoupleStore((s) => s.couple)

  const [isOpen, setIsOpen] = useState(false)
  const [editing, setEditing] = useState<Schedule | null>(null)
  const [title, setTitle] = useState('')
  const [location, setLocation] = useState('')
  const [isAllDay, setIsAllDay] = useState(false)
  const [range, setRange] = useState(() => getDefaultRange(selectedDate))
  const [notes, setNotes] = useState('')
  const [isPrivate, setIsPrivate] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // The partner may have seen a shared schedule already, so it cannot become a secret afterwards.
  const canChangePrivacy =
    !editing || (editing.scheduleType !== 'SHARED' && editing.creatorId === user?.id)

  const openAdd = () => {
    setEditing(null)
    setTitle('')
    setLocation('')
    setIsAllDay(false)
    setRange(getDefaultRange(selectedDate))
    setNotes('')
    setIsPrivate(false)
    setError(null)
    setIsOpen(true)
  }

  const openEdit = (schedule: Schedule) => {
    setEditing(schedule)
    setTitle(schedule.title)
    setLocation(schedule.locationData?.name || '')
    setIsAllDay(schedule.isAllDay)
    setRange({ start: new Date(schedule.startDatetime), end: new Date(schedule.endDatetime) })
    setNotes(schedule.description ?? '')
    setIsPrivate(schedule.scheduleType !== 'SHARED')
    setError(null)
    setIsOpen(true)
  }

  const close = () => {
    setIsOpen(false)
    setEditing(null)
    setError(null)
  }

  const save = async () => {
    if (!title.trim() || !user || !couple || saving) return
    const stored = toStoredRange(range, isAllDay)
    if (!stored) {
      setError('종료가 시작보다 빠릅니다. 날짜와 시간을 확인해 주세요.')
      return
    }
    setSaving(true)
    setError(null)

    try {
      const fields = {
        title: title.trim(),
        description: notes.trim(),
        startDatetime: stored.start.toISOString(),
        endDatetime: stored.end.toISOString(),
        isAllDay,
        locationData: location.trim() ? { name: location.trim() } : null,
        ...(canChangePrivacy && { scheduleType: isPrivate ? 'PRIVATE' : 'SHARED' } as const),
      }

      const { data, error: saveError } = editing
        ? await scheduleUseCase.updateSchedule(editing.id, fields)
        : await scheduleUseCase.createSchedule({
            scheduleType: 'SHARED',
            ...fields,
            coupleId: couple.id,
            creatorId: user.id,
          })
      if (saveError || !data) {
        setError(
          `일정 ${editing ? '수정' : '등록'}에 실패했습니다: ${saveError ?? '알 수 없는 오류'}`
        )
        return
      }
      useScheduleRevision.getState().bump()
      close()
    } catch (err) {
      setError(err instanceof Error ? err.message : '일정 저장 중 오류가 발생했습니다.')
    } finally {
      setSaving(false)
    }
  }

  return {
    isOpen,
    editing,
    title,
    location,
    notes,
    isAllDay,
    isPrivate,
    canChangePrivacy,
    startDate: range.start,
    endDate: range.end,
    startTime: format(range.start, 'HH:mm'),
    endTime: format(range.end, 'HH:mm'),
    saving,
    error,
    setTitle,
    setLocation,
    setNotes,
    setStartDate: (day: Date) => setRange((prev) => withStartDate(prev, day)),
    setEndDate: (day: Date) => setRange((prev) => withEndDate(prev, day)),
    setStartTime: (time: string) => setRange((prev) => withStartTime(prev, time)),
    setEndTime: (time: string) => setRange((prev) => withEndTime(prev, time)),
    toggleAllDay: () => setIsAllDay((prev) => !prev),
    togglePrivate: () => setIsPrivate((prev) => !prev),
    openAdd,
    openEdit,
    close,
    save,
  }
}
