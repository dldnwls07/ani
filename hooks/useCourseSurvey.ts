import { useState } from 'react'
import { format, startOfDay } from 'date-fns'
import { ko } from 'date-fns/locale'
import type { CourseSetup } from '@/application/course/usecases/CourseSurveyUseCase'
import { CourseAnswers, EMPTY_ANSWERS } from '@/domain/course/entities/CourseAnswers'
import { COURSE_LABELS } from '@/domain/course/entities/courseLabels'
import { parseLocalDateString } from '@/domain/shared/localDate'
import { courseSurveyUseCase } from '@/infrastructure/di/usecases'
import { useAuthStore } from './useAuthStore'
import { useCalendar } from './useCalendar'
import { useCoupleStore } from './useCoupleStore'
import { useDatePlannerStore } from './useDatePlannerStore'
import { showToast } from './useToast'

export const SURVEY_STEPS = ['date', 'area', 'mood', 'food', 'budget', 'transport'] as const
export type SurveyStep = (typeof SURVEY_STEPS)[number]

/** One line per question. Empty when it was skipped. */
function summarize(date: Date, answers: CourseAnswers): Record<SurveyStep, string> {
  const { timeSlot, area, moods, foods, avoid, budget, transport } = answers
  const wanted = foods.map((food) => COURSE_LABELS.foods[food]).join(', ')
  return {
    date: [format(date, 'M월 d일 (EEE)', { locale: ko }), timeSlot && COURSE_LABELS.timeSlot[timeSlot]]
      .filter(Boolean)
      .join(' · '),
    area: area.trim(),
    mood: moods.map((mood) => COURSE_LABELS.moods[mood]).join(', '),
    food: [wanted, avoid.trim() && `${avoid.trim()} 빼고`].filter(Boolean).join(' · '),
    budget: budget ? COURSE_LABELS.budget[budget] : '',
    transport: transport ? COURSE_LABELS.transport[transport] : '',
  }
}

/** One question at a time, then a summary (`step` is null). Only the date is required. */
export function useCourseSurvey(setup: CourseSetup) {
  const userId = useAuthStore((s) => s.user?.id)
  const coupleId = useCoupleStore((s) => s.couple?.id)
  const planner = useDatePlannerStore()
  // After a failed course the answers are still there, so it starts at the summary.
  const [index, setIndex] = useState(planner.answers ? SURVEY_STEPS.length : 0)
  const [isEditing, setIsEditing] = useState(false)
  const [answers, setAnswers] = useState<CourseAnswers>(
    () => planner.answers ?? { ...EMPTY_ANSWERS, ...setup.preferences }
  )
  const calendar = useCalendar(parseLocalDateString(planner.targetDate ?? '') ?? undefined)
  const { selectedDate } = calendar

  const step: SurveyStep | null = SURVEY_STEPS[index] ?? null
  const summary = summarize(selectedDate, answers)
  const isPastDate = selectedDate < startOfDay(new Date())

  const submit = () => {
    if (!userId || !coupleId || isPastDate || setup.remaining === 0) return
    void courseSurveyUseCase.savePreferences(userId, answers).then(({ error }) => {
      if (error) showToast('답을 저장하지 못했어요. 다음에 다시 골라 주세요.')
    })
    void planner.generate(coupleId, format(selectedDate, 'yyyy-MM-dd'), {
      ...answers,
      partnerAvoid: setup.partnerAvoid,
    })
  }

  return {
    step,
    stepNumber: index + 1,
    calendar,
    answers,
    summary,
    isPastDate,
    error: planner.error,
    update: (patch: Partial<CourseAnswers>) => setAnswers((current) => ({ ...current, ...patch })),
    next: () => {
      setIndex(isEditing ? SURVEY_STEPS.length : index + 1)
      setIsEditing(false)
    },
    back: index > 0 && !isEditing ? () => setIndex(index - 1) : null,
    /** Opens one question from the summary and returns there afterwards. */
    edit: (target: SurveyStep) => {
      setIndex(SURVEY_STEPS.indexOf(target))
      setIsEditing(true)
    },
    submit,
  }
}
