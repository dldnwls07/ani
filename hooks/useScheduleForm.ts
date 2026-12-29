import { useState } from 'react'
import { format } from 'date-fns'
import { Schedule } from '@/domain/schedule/entities/Schedule'
import { addOneHour, getNextHalfHour } from '@/domain/shared/localDate'
import { scheduleUseCase } from '@/infrastructure/di/usecases'
import { useAuthStore } from './useAuthStore'
import { useCoupleStore } from './useCoupleStore'
import { useScheduleRevision } from './useScheduleRevision'

function toDateRange(day: Date, isAllDay: boolean, startTime: string, endTime: string) {
  const start = new Date(day)
  const end = new Date(day)
  if (isAllDay) {
    start.setHours(0, 0, 0, 0)
    end.setHours(23, 59, 59, 999)
  } else {
    const [startHours, startMinutes] = startTime.split(':').map(Number)
    const [endHours, endMinutes] = endTime.split(':').map(Number)
    start.setHours(startHours, startMinutes, 0, 0)
    end.setHours(endHours, endMinutes, 0, 0)
    if (end <= start) end.setDate(end.getDate() + 1)
  }
  return { startDatetime: start.toISOString(), endDatetime: end.toISOString() }
}

/** State and save logic of the add/edit schedule sheet. */
export function useScheduleForm(selectedDate: Date) {
  const user = useAuthStore((s) => s.user)
  const couple = useCoupleStore((s) => s.couple)

  const [isOpen, setIsOpen] = useState(false)
  const [editing, setEditing] = useState<Schedule | null>(null)
  const [title, setTitle] = useState('')
  const [location, setLocation] = useState('')
  const [isAllDay, setIsAllDay] = useState(false)
  const [startTime, setStartTime] = useState(() => getNextHalfHour())
  const [endTime, setEndTime] = useState(() => addOneHour(getNextHalfHour()))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // An overnight schedule can be opened from its second day; it must stay on the day it starts.
  const date = editing ? new Date(editing.startDatetime) : selectedDate

  const openAdd = () => {
    const next = getNextHalfHour()
    setEditing(null)
    setTitle('')
    setLocation('')
    setIsAllDay(false)
    setStartTime(next)
    setEndTime(addOneHour(next))
    setError(null)
    setIsOpen(true)
  }

  const openEdit = (schedule: Schedule) => {
    setEditing(schedule)
    setTitle(schedule.title)
    setLocation(schedule.locationData?.name || '')
    setIsAllDay(schedule.isAllDay)
    setStartTime(format(new Date(schedule.startDatetime), 'HH:mm'))
    setEndTime(format(new Date(schedule.endDatetime), 'HH:mm'))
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
    setSaving(true)
    setError(null)

    const fields = {
      title: title.trim(),
      ...toDateRange(date, isAllDay, startTime, endTime),
      isAllDay,
      locationData: location.trim() ? { name: location.trim() } : null,
    }

    try {
      const { data, error: saveError } = editing
        ? await scheduleUseCase.updateSchedule(editing.id, fields)
        : await scheduleUseCase.createSchedule({
            ...fields,
            coupleId: couple.id,
            creatorId: user.id,
            description: '',
            scheduleType: 'SHARED',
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
    date,
    title,
    location,
    isAllDay,
    startTime,
    endTime,
    saving,
    error,
    setTitle,
    setLocation,
    setStartTime,
    setEndTime,
    toggleAllDay: () => setIsAllDay((prev) => !prev),
    openAdd,
    openEdit,
    close,
    save,
  }
}
