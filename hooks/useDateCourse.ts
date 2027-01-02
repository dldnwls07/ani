import { useRef, useState } from 'react'
import { format } from 'date-fns'
import { getTimeRange, parseLocalDateString } from '@/domain/shared/localDate'
import type { DateCourseItem } from '@/application/course/usecases/DatePlannerUseCase'
import { scheduleUseCase } from '@/infrastructure/di/usecases'
import { useAuthStore } from './useAuthStore'
import { useCoupleStore } from './useCoupleStore'
import { useDatePlannerStore } from './useDatePlannerStore'
import { useScheduleRevision } from './useScheduleRevision'
import { showToast } from './useToast'

/** Date choice, generation and "add to calendar" logic of a date course. */
export function useDateCourse({ onSaved }: { onSaved?: () => void } = {}) {
  const user = useAuthStore((s) => s.user)
  const couple = useCoupleStore((s) => s.couple)
  const planner = useDatePlannerStore()
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  // Retrying after a partial failure must not register the saved places twice.
  const savedItemsRef = useRef(new WeakSet<DateCourseItem>())
  const [editedDate, setEditedDate] = useState<string | null>(null)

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
    if (!planner.result || !user || !couple || saving) return
    setSaving(true)
    setSaveError(null)

    try {
      const aiItems = planner.result.items.filter((item) => item.isAI !== false)
      if (aiItems.length === 0) {
        setSaveError('등록할 추천 일정이 없습니다.')
        return
      }
      if (!parsedDate) {
        setSaveError('올바른 날짜를 선택해 주세요.')
        return
      }

      const failedPlaces: string[] = []
      let savedCount = 0

      for (const item of aiItems) {
        if (savedItemsRef.current.has(item)) {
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
          title: `${item.place} (AI 추천)`,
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
        savedItemsRef.current.add(item)
        savedCount += 1
      }

      if (savedCount > 0) useScheduleRevision.getState().bump()

      if (failedPlaces.length > 0) {
        setSaveError(
          `일정 저장에 실패했습니다 (${savedCount}/${aiItems.length}건 저장됨): ${failedPlaces[0]}`
        )
        return
      }

      reset()
      showToast('데이트 코스를 캘린더에 담았어요')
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
    isVerified: planner.isVerified,
    result: planner.result,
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
