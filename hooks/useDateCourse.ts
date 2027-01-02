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
  if (!range) return { data: null, error: `시간을 읽을 수 없어요 (${item.time})` }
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
export function useDateCourse() {
  const userId = useAuthStore((s) => s.user?.id)
  const coupleId = useCoupleStore((s) => s.couple?.id)
  const planner = useDatePlannerStore(
    useShallow((s) => ({
      recommendation: s.result,
      courseIndex: s.courseIndex,
      isGenerating: s.isGenerating,
      isSwapping: s.isSwapping,
      isSaved: s.isSaved,
      error: s.error,
      targetDate: s.targetDate,
      answers: s.answers,
      generate: s.generate,
      markSaved: s.markSaved,
      clear: s.clear,
    }))
  )
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  const course = planner.recommendation?.courses[planner.courseIndex] ?? null
  const localDate = planner.targetDate ?? formatLocalDate(new Date())
  const parsedDate = parseLocalDateString(localDate)

  const reset = () => {
    setSaveError(null)
    planner.clear()
  }

  const generate = () => {
    if (!coupleId || !parsedDate) return
    setSaveError(null)
    void planner.generate(coupleId, localDate, planner.answers ?? undefined)
  }

  const addToCalendar = async () => {
    const { recommendation } = planner
    if (!recommendation || !course || !userId || !coupleId) return
    if (saving || planner.isSwapping || planner.isSaved) return
    if (!parsedDate) {
      setSaveError('날짜를 다시 골라 주세요.')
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
        `일정을 다 담지 못했어요 (${course.items.length}개 중 ${savedCount}개 담음): ${failures[0]}`
      )
      return
    }
    planner.markSaved(recommendation)
  }

  return {
    isGenerating: planner.isGenerating,
    result: course,
    /** Some of it is in the calendar already. Changing it now would leave the old place there. */
    isLocked: planner.isSaved || Boolean(course?.items.some((item) => savedItems.has(item))),
    generateError: planner.error,
    localDate,
    parsedDate,
    saving,
    saveError,
    generate,
    addToCalendar,
    reset,
  }
}
