import { useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { format, startOfDay } from 'date-fns'
import { ko } from 'date-fns/locale'
import type { CourseSetup } from '@/application/course/usecases/CourseSurveyUseCase'
import { CourseAnswers, EMPTY_ANSWERS, hasPreferences } from '@/domain/course/entities/CourseAnswers'
import { COURSE_LABELS } from '@/domain/course/entities/courseLabels'
import { formatLocalDate, parseLocalDateString } from '@/domain/shared/localDate'
import { courseSurveyUseCase } from '@/infrastructure/di/usecases'
import { attempt } from './attempt'
import { useAuthStore } from './useAuthStore'
import { useCalendar } from './useCalendar'
import { useCoupleStore } from './useCoupleStore'
import { useDatePlannerStore } from './useDatePlannerStore'
import { showToast } from './useToast'

export const SURVEY_STEPS = ['date', 'area', 'mood', 'food', 'budget', 'transport'] as const
export type SurveyStep = (typeof SURVEY_STEPS)[number]

const NOT_KEPT = '답을 저장하지 못했어요. 다음에 다시 골라 주세요.'

/** One line per question. Empty when it was skipped. */
function summarize(date: Date, answers: CourseAnswers): Record<SurveyStep, string> {
  const {
    timeSlot,
    area,
    moods,
    moodOther,
    foods,
    foodOther,
    avoid,
    budget,
    budgetOther,
    transport,
    transportOther,
  } = answers
  const wanted = [...foods.map((food) => COURSE_LABELS.foods[food]), foodOther.trim()]
    .filter(Boolean)
    .join(', ')
  return {
    date: [format(date, 'M월 d일 (EEE)', { locale: ko }), timeSlot && COURSE_LABELS.timeSlot[timeSlot]]
      .filter(Boolean)
      .join(' · '),
    area: area.trim(),
    mood: [...moods.map((mood) => COURSE_LABELS.moods[mood]), moodOther.trim()]
      .filter(Boolean)
      .join(', '),
    food: [wanted, avoid.trim() && `${avoid.trim()} 빼고`].filter(Boolean).join(' · '),
    budget: budget ? COURSE_LABELS.budget[budget] : budgetOther.trim(),
    transport: transport ? COURSE_LABELS.transport[transport] : transportOther.trim(),
  }
}

/** One question at a time, then a summary (`step` is null). Only the date is required. */
export function useCourseSurvey(setup: CourseSetup) {
  const userId = useAuthStore((s) => s.user?.id)
  const coupleId = useCoupleStore((s) => s.couple?.id)
  const planner = useDatePlannerStore(
    useShallow(({ error, answers, targetDate, generate, setAnswers }) => ({
      error,
      answers,
      targetDate,
      generate,
      setAnswers,
    }))
  )
  const answers = planner.answers ?? { ...EMPTY_ANSWERS, ...setup.preferences }
  const calendar = useCalendar(parseLocalDateString(planner.targetDate ?? '') ?? undefined)
  const { selectedDate } = calendar
  const isPastDate = selectedDate < startOfDay(new Date())

  // Somebody who has answered before, or whose course just failed, starts at the summary. A day that
  // has passed is the one thing they must change first.
  const startsAtSummary = planner.error !== null || hasPreferences(setup.preferences)
  const [index, setIndex] = useState(startsAtSummary && !isPastDate ? SURVEY_STEPS.length : 0)
  const [isEditing, setIsEditing] = useState(startsAtSummary)

  const step: SurveyStep | null = SURVEY_STEPS[index] ?? null
  const summary = summarize(selectedDate, answers)

  const submit = () => {
    if (!userId || !coupleId || isPastDate || setup.remaining === 0) return
    void attempt(() => courseSurveyUseCase.savePreferences(userId, answers), NOT_KEPT).then(
      ({ error }) => {
        if (error !== null) showToast(NOT_KEPT)
      }
    )
    void planner.generate(coupleId, formatLocalDate(selectedDate), {
      ...answers,
      partnerAvoid: setup.partnerAvoid,
    })
  }

  return {
    step,
    stepNumber: index + 1,
    /** One answer is being changed from the summary. */
    isEditing,
    calendar,
    answers,
    summary,
    isPastDate,
    error: planner.error,
    update: (patch: Partial<CourseAnswers>) => planner.setAnswers({ ...answers, ...patch }),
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
