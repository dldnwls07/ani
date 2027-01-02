import { useState } from 'react'
import { format } from 'date-fns'
import { getTimeRange, parseLocalDateString } from '@/domain/shared/localDate'
import type { DateCourseItem } from '@/domain/course/entities/DateCourse'
import { scheduleUseCase } from '@/infrastructure/di/usecases'
import { useAuthStore } from './useAuthStore'
import { useCoupleStore } from './useCoupleStore'
import { useDatePlannerStore } from './useDatePlannerStore'
import { useScheduleRevision } from './useScheduleRevision'

/** Retrying after a partial failure must not register a saved place twice, even on a new screen. */
const savedItems = new WeakSet<DateCourseItem>()

/** Date choice, generation and "add to calendar" logic of a date course. */
export function useDateCourse({ onSaved }: { onSaved?: () => void } = {}) {
  const user = useAuthStore((s) => s.user)
  const couple = useCoupleStore((s) => s.couple)
  const planner = useDatePlannerStore()
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [editedDate, setEditedDate] = useState<string | null>(null)

  const result = planner.result?.courses[planner.courseIndex] ?? null
  const localDate = editedDate ?? planner.targetDate ?? format(new Date(), 'yyyy-MM-dd')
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
    if (!couple || !parsedDate) return
    resetLocalState()
    void planner.generate(couple.id, localDate, planner.answers ?? undefined)
  }

  const addToCalendar = async () => {
    const recommendation = planner.result
    if (!recommendation || !result || !user || !couple || saving || planner.isSwapping || planner.isSaved) return
    setSaving(true)
    setSaveError(null)

    try {
      if (!parsedDate) {
        setSaveError('올바른 날짜를 선택해 주세요.')
        return
      }

      const failedPlaces: string[] = []
      let savedCount = 0

      for (const item of result.items) {
        if (savedItems.has(item)) {
          savedCount += 1
          continue
        }
        const range = getTimeRange(parsedDate, item.time, item.endTime)
        if (!range) {
          failedPlaces.push(`${item.place}: 올바르지 않은 시간 형식(${item.time})`)
          continue
        }

        const { error } = await scheduleUseCase.createSchedule({
          coupleId: couple.id,
          creatorId: user.id,
          title: item.proposedName ? `${item.place} (AI 추천)` : item.place,
          description: item.recommendation,
          startDatetime: range.start.toISOString(),
          endDatetime: range.end.toISOString(),
          isAllDay: false,
          scheduleType: 'SHARED',
          locationData: { name: item.place },
        })

        if (error) {
          failedPlaces.push(`${item.place}: ${error}`)
          continue
        }
        savedItems.add(item)
        savedCount += 1
      }

      if (savedCount > 0) useScheduleRevision.getState().bump()

      if (failedPlaces.length > 0) {
        setSaveError(
          `일정 저장에 실패했습니다 (${savedCount}/${result.items.length}건 저장됨): ${failedPlaces[0]}`
        )
        return
      }

      planner.markSaved(recommendation)
      onSaved?.()
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : '일정 저장 중 오류가 발생했습니다.')
    } finally {
      setSaving(false)
    }
  }

  return {
    isOpen: planner.isModalOpen,
    isGenerating: planner.isGenerating,
    result,
    /** Some of it is in the calendar already. Changing it now would leave the old place there. */
    isLocked: planner.isSaved || Boolean(result?.items.some((item) => savedItems.has(item))),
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
