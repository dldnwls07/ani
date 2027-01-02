import { create } from 'zustand'
import { format } from 'date-fns'
import type { CourseAnswers } from '@/domain/course/entities/CourseAnswers'
import type { DateCourseItem, Recommendation, SwapWish } from '@/domain/course/entities/DateCourse'
import { datePlannerUseCase } from '@/infrastructure/di/usecases'
import { UUID } from '@/domain/shared/types'

interface DatePlannerState {
  isGenerating: boolean
  /** Courses to choose from. */
  result: Recommendation | null
  /** The one being looked at. */
  courseIndex: number
  /** It is in the calendar, so it can no longer be changed here. */
  isSaved: boolean
  isSwapping: boolean
  /** Why the last place could not be swapped. */
  swapError: string | null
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
  selectCourse: (index: number) => void
  /** Puts a place of their own choice into the course on screen. */
  replaceItem: (itemIndex: number, item: DateCourseItem) => void
  /** Asks the AI for another place. True when it found one. */
  swapPlace: (itemIndex: number, wish: SwapWish) => Promise<boolean>
  clearSwapError: () => void
  /** Ignored when another course has taken its place in the meantime. */
  markSaved: (saved: Recommendation) => void
  generate: (coupleId: UUID, date: string, answers?: CourseAnswers) => Promise<void>
  setAnswers: (answers: CourseAnswers) => void
  /** Closes the message about a failed course. A course from before the failure stays. */
  dismiss: () => void
  clear: () => void
}

const EMPTY = {
  isGenerating: false,
  result: null,
  courseIndex: 0,
  isSaved: false,
  isSwapping: false,
  swapError: null,
  error: null,
  targetDate: null,
  answers: null,
  isModalOpen: false,
}

/** Times of a course do not change, so the index finds the same stop later. */
function withItem(
  result: Recommendation,
  courseIndex: number,
  itemIndex: number,
  item: DateCourseItem
): Recommendation {
  return {
    ...result,
    courses: result.courses.map((course, index) =>
      index === courseIndex
        ? { ...course, items: course.items.map((old, i) => (i === itemIndex ? item : old)) }
        : course
    ),
  }
}

const SWAP_FAILED = '장소를 바꾸지 못했습니다.'
const FAILED = '데이트 코스를 만들지 못했습니다.'

/** Changes when the state is cleared, so a course that arrives after signing out is dropped. */
let run = 0

export const useDatePlannerStore = create<DatePlannerState>((set, get) => ({
  ...EMPTY,
  surveyKey: 0,

  selectDate: (date) => {
    const { isGenerating, isSaved, targetDate, surveyKey } = get()
    if (isGenerating) return
    // The day may have been changed in the questions since, so they restart for the same day too.
    const isNewStart = date !== targetDate || isSaved
    // A place still being looked up belongs to the course that is dropped here.
    if (isNewStart) run += 1
    set({ ...(isNewStart && EMPTY), targetDate: date, surveyKey: surveyKey + 1 })
  },

  openModal: (date) => {
    get().selectDate(date || get().targetDate || format(new Date(), 'yyyy-MM-dd'))
    set({ isModalOpen: true })
  },

  closeModal: () => set({ isModalOpen: false }),

  // Opens the result modal from the floating overlay notification
  openResultModal: () => set({ isModalOpen: true }),

  selectCourse: (courseIndex) => set({ courseIndex, swapError: null }),

  replaceItem: (itemIndex, item) => {
    const { result, courseIndex, isSwapping } = get()
    if (!result || isSwapping) return
    set({ result: withItem(result, courseIndex, itemIndex, item) })
  },

  swapPlace: async (itemIndex, wish) => {
    const { result, courseIndex, answers, isSwapping } = get()
    if (!result || isSwapping) return false
    const current = run
    set({ isSwapping: true, swapError: null })

    const { data, error } = await datePlannerUseCase
      .swapPlace({ id: result.id, course: result.courses[courseIndex], itemIndex, wish, answers })
      .catch((e: unknown) => {
        console.error(e)
        return { data: null, error: SWAP_FAILED }
      })
    if (current !== run) return false
    const { item = null, message = null, swapsLeft = result.swapsLeft } = data ?? {}
    const changed = item ? withItem(result, courseIndex, itemIndex, item) : result
    set({
      isSwapping: false,
      swapError: item ? null : (error ?? message ?? SWAP_FAILED),
      result: { ...changed, swapsLeft },
    })
    return item !== null
  },

  clearSwapError: () => set({ swapError: null }),

  markSaved: (saved) => {
    if (get().result === saved) set({ isSaved: true })
  },

  generate: async (coupleId, date, answers) => {
    // A second tap must not pay for a second course.
    const previous = get()
    if (previous.isGenerating || previous.isSwapping) return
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
        ? { isGenerating: false, result: data }
        : {
            isGenerating: false,
            error: error || FAILED,
            // Courses are few a day, so a failed retry gives the last one back.
            ...(previous.result && {
              result: previous.result,
              courseIndex: previous.courseIndex,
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
