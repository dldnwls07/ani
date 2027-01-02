import { create } from 'zustand'
import { format } from 'date-fns'
import type { DateCourse } from '@/application/course/usecases/DatePlannerUseCase'
import type { CourseAnswers } from '@/domain/course/entities/CourseAnswers'
import { datePlannerUseCase } from '@/infrastructure/di/usecases'
import { UUID } from '@/domain/shared/types'

interface DatePlannerState {
  isGenerating: boolean
  isVerified: boolean
  result: DateCourse | null
  /** Why the last course could not be made. Kept until dismissed or another course is asked for. */
  error: string | null
  targetDate: string | null
  /** The answers so far. They outlive the screen, and another try uses them again. */
  answers: CourseAnswers | null
  isModalOpen: boolean
  /** Changes when the questions should start again. */
  surveyKey: number

  /** Asks again from this day. A course being made, or one for the same day, stays. */
  selectDate: (date: string) => void
  openModal: (date?: string) => void
  closeModal: () => void
  openResultModal: () => void
  generate: (coupleId: UUID, date: string, answers?: CourseAnswers) => Promise<void>
  setAnswers: (answers: CourseAnswers) => void
  /** Closes the message about a failed course. A course from before the failure stays. */
  dismiss: () => void
  clear: () => void
}

const EMPTY = {
  isGenerating: false,
  isVerified: false,
  result: null,
  error: null,
  targetDate: null,
  answers: null,
  isModalOpen: false,
}

const FAILED = '데이트 코스를 만들지 못했습니다.'

/** Changes when the state is cleared, so a course that arrives after signing out is dropped. */
let run = 0

export const useDatePlannerStore = create<DatePlannerState>((set, get) => ({
  ...EMPTY,
  surveyKey: 0,

  selectDate: (date) => {
    const { isGenerating, targetDate, surveyKey } = get()
    if (isGenerating) return
    // The day may have been changed in the questions since, so they restart for the same day too.
    set({ ...(date !== targetDate && EMPTY), targetDate: date, surveyKey: surveyKey + 1 })
  },

  openModal: (date) => {
    get().selectDate(date || get().targetDate || format(new Date(), 'yyyy-MM-dd'))
    set({ isModalOpen: true })
  },

  closeModal: () => set({ isModalOpen: false }),

  // Opens the result modal from the floating overlay notification
  openResultModal: () => set({ isModalOpen: true }),

  generate: async (coupleId, date, answers) => {
    // A second tap must not pay for a second course.
    const previous = get()
    if (previous.isGenerating) return
    const current = ++run
    set({ ...EMPTY, isGenerating: true, targetDate: date, answers: answers ?? null })

    const { data, error } = await datePlannerUseCase
      .getAIRecommendation(coupleId, date, answers)
      .catch((e: unknown) => {
        console.error(e)
        return { data: null, error: FAILED }
      })
    if (current !== run) return
    set(
      data && !error
        ? { isGenerating: false, result: data, isVerified: data.verified === true }
        : {
            isGenerating: false,
            error: error || FAILED,
            // Courses are few a day, so a failed retry gives the last one back.
            ...(previous.result && {
              result: previous.result,
              isVerified: previous.isVerified,
              targetDate: previous.targetDate,
              answers: previous.answers,
            }),
          }
    )
  },

  setAnswers: (answers) => set({ answers }),

  dismiss: () => {
    const { error, result, clear } = get()
    if (error && result) set({ error: null })
    else clear()
  },

  clear: () => {
    run += 1
    set(({ surveyKey }) => ({ ...EMPTY, surveyKey: surveyKey + 1 }))
  },
}))
