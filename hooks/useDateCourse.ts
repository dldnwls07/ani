import { useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { formatLocalDate, getTimeRange, parseLocalDateString } from '@/domain/shared/localDate'
import type { DateCourseItem } from '@/domain/course/entities/DateCourse'
import type { NewSchedule } from '@/domain/schedule/entities/Schedule'
import { Result } from '@/domain/shared/types'
import { scheduleUseCase } from '@/infrastructure/di/usecases'
import { attempt } from './attempt'
import { useAuthStore } from './useAuthStore'
import { useCoupleStore } from './useCoupleStore'
import { useDatePlannerStore } from './useDatePlannerStore'
import { useScheduleRevision } from './useScheduleRevision'

/** Retrying after a partial failure must not register a saved place twice, even on a new screen. */
const savedItems = new WeakSet<DateCourseItem>()

async function saveStop(
  item: DateCourseItem,
  day: Date,
  owner: Pick<NewSchedule, 'coupleId' | 'creatorId'>
): Promise<Result<unknown>> {
  const range = getTimeRange(day, item.time, item.endTime)
  if (!range) return { data: null, error: `올바르지 않은 시간 형식(${item.time})` }
  return attempt(
    () =>
      scheduleUseCase.createSchedule({
        ...owner,
        title: item.proposedName ? `${item.place} (AI 추천)` : item.place,
        description: item.recommendation,
        startDatetime: range.start.toISOString(),
        endDatetime: range.end.toISOString(),
        isAllDay: false,
        scheduleType: 'SHARED',
        locationData: { name: item.place },
      }),
    '잠시 후 다시 시도해 주세요.'
  )
}

/** Date choice, generation and "add to calendar" logic of a date course. */
export function useDateCourse({ onSaved }: { onSaved?: () => void } = {}) {
  const userId = useAuthStore((s) => s.user?.id)
  const coupleId = useCoupleStore((s) => s.couple?.id)
  const planner = useDatePlannerStore(
    useShallow((s) => ({
      recommendation: s.result,
      courseIndex: s.courseIndex,
      isModalOpen: s.isModalOpen,
      isGenerating: s.isGenerating,
      isSwapping: s.isSwapping,
      isSaved: s.isSaved,
      error: s.error,
      targetDate: s.targetDate,
      answers: s.answers,
      generate: s.generate,
      markSaved: s.markSaved,
      closeModal: s.closeModal,
      clear: s.clear,
    }))
  )
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [editedDate, setEditedDate] = useState<string | null>(null)

  const course = planner.recommendation?.courses[planner.courseIndex] ?? null
  const localDate = editedDate ?? planner.targetDate ?? formatLocalDate(new Date())
  const parsedDate = parseLocalDateString(localDate)

  const resetLocalState = () => {
    setSaveError(null)
    setEditedDate(null)
  }

  const close = () => {
    resetLocalState()
    planner.closeModal()
  }

  const reset = () => {
    resetLocalState()
    planner.clear()
  }

  const generate = () => {
    if (!coupleId || !parsedDate) return
    resetLocalState()
    void planner.generate(coupleId, localDate, planner.answers ?? undefined)
  }

  const addToCalendar = async () => {
    const { recommendation } = planner
    if (!recommendation || !course || !userId || !coupleId) return
    if (saving || planner.isSwapping || planner.isSaved) return
    if (!parsedDate) {
      setSaveError('올바른 날짜를 선택해 주세요.')
      return
    }
    setSaving(true)
    setSaveError(null)

    const failures: string[] = []
    for (const item of course.items) {
      if (savedItems.has(item)) continue
      const { error } = await saveStop(item, parsedDate, { coupleId, creatorId: userId })
      if (error === null) savedItems.add(item)
      else failures.push(`${item.place}: ${error}`)
    }
    setSaving(false)

    const savedCount = course.items.length - failures.length
    if (savedCount > 0) useScheduleRevision.getState().bump()
    if (failures.length > 0) {
      setSaveError(
        `일정 저장에 실패했습니다 (${savedCount}/${course.items.length}건 저장됨): ${failures[0]}`
      )
      return
    }
    planner.markSaved(recommendation)
    onSaved?.()
  }

  return {
    isOpen: planner.isModalOpen,
    isGenerating: planner.isGenerating,
    result: course,
    /** Some of it is in the calendar already. Changing it now would leave the old place there. */
    isLocked: planner.isSaved || Boolean(course?.items.some((item) => savedItems.has(item))),
    generateError: planner.error,
    localDate,
    parsedDate,
    setLocalDate: setEditedDate,
    saving,
    saveError,
    generate,
    addToCalendar,
    reset,
    close,
  }
}
