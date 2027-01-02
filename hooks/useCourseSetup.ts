import { useCallback, useEffect, useState } from 'react'
import type { CourseSetup } from '@/application/course/usecases/CourseSurveyUseCase'
import { courseSurveyUseCase } from '@/infrastructure/di/usecases'
import { useAuthStore } from './useAuthStore'
import { useDatePlannerStore } from './useDatePlannerStore'

/** Saved answers and today's remaining courses. Read again whenever a course has been made. */
export function useCourseSetup() {
  const userId = useAuthStore((s) => s.user?.id)
  const isGenerating = useDatePlannerStore((s) => s.isGenerating)
  const [setup, setSetup] = useState<CourseSetup | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [revision, setRevision] = useState(0)
  const reload = useCallback(() => setRevision((current) => current + 1), [])

  useEffect(() => {
    if (!userId || isGenerating) return
    let isCurrent = true
    void courseSurveyUseCase.prepare(userId).then((result) => {
      if (!isCurrent) return
      setError(result.error ? '저장한 답과 남은 횟수를 불러오지 못했어요.' : null)
      if (result.data) setSetup(result.data)
    })
    return () => {
      isCurrent = false
    }
  }, [userId, isGenerating, revision])

  return { setup, error, reload }
}
