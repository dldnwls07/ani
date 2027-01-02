// ============================================================
// Answers to the questions asked before a date course is made (Domain layer)
// ============================================================
import { UUID } from '@/domain/shared/types'

export const COURSE_TIME_SLOTS = ['ALL_DAY', 'AFTERNOON', 'EVENING'] as const
export const COURSE_MOODS = ['CALM', 'LIVELY', 'ROMANTIC', 'UNIQUE', 'ACTIVE', 'NATURE'] as const
export const COURSE_FOODS = ['KOREAN', 'JAPANESE', 'CHINESE', 'WESTERN', 'ASIAN', 'DESSERT'] as const
export const COURSE_BUDGETS = ['UNDER_50K', 'UNDER_100K', 'OVER_100K'] as const
export const COURSE_TRANSPORTS = ['WALK', 'TRANSIT', 'CAR'] as const

export type CourseTimeSlot = (typeof COURSE_TIME_SLOTS)[number]
export type CourseMood = (typeof COURSE_MOODS)[number]
export type CourseFood = (typeof COURSE_FOODS)[number]
export type CourseBudget = (typeof COURSE_BUDGETS)[number]
export type CourseTransport = (typeof COURSE_TRANSPORTS)[number]

export const MAX_AREA_LENGTH = 30
export const MAX_AVOID_LENGTH = 60
export const MAX_OTHER_LENGTH = 40
/** Courses one account can ask for in a day. `consume_course_quota` in the database enforces it. */
export const DAILY_COURSE_LIMIT = 3
/** Places the AI swaps in one recommendation. `consume_course_swap` in the database enforces it. */
export const SWAPS_PER_RECOMMENDATION = 3

/** Lasting tastes of one person, saved and filled in the next time. */
export interface DatePreferences {
  readonly moods: readonly CourseMood[]
  readonly moodOther: string
  readonly foods: readonly CourseFood[]
  readonly foodOther: string
  readonly avoid: string
  readonly budget: CourseBudget | null
  readonly budgetOther: string
  readonly transport: CourseTransport | null
  readonly transportOther: string
}

export interface SavedDatePreferences extends DatePreferences {
  readonly userId: UUID
}

/** Everything a course is made from. An empty answer means the question was skipped. */
export interface CourseAnswers extends DatePreferences {
  readonly timeSlot: CourseTimeSlot | null
  readonly area: string
  /** What the other partner avoids, taken from their saved preferences. */
  readonly partnerAvoid: string
}

export const EMPTY_PREFERENCES: DatePreferences = {
  moods: [],
  moodOther: '',
  foods: [],
  foodOther: '',
  avoid: '',
  budget: null,
  budgetOther: '',
  transport: null,
  transportOther: '',
}

/** Whether somebody has told their tastes before. */
export const hasPreferences = ({
  moods,
  moodOther,
  foods,
  foodOther,
  avoid,
  budget,
  budgetOther,
  transport,
  transportOther,
}: DatePreferences) =>
  moods.length > 0 ||
  moodOther !== '' ||
  foods.length > 0 ||
  foodOther !== '' ||
  avoid !== '' ||
  budget !== null ||
  budgetOther !== '' ||
  transport !== null ||
  transportOther !== ''

export const EMPTY_ANSWERS: CourseAnswers = {
  ...EMPTY_PREFERENCES,
  timeSlot: null,
  area: '',
  partnerAvoid: '',
}

export function isOneOf<T extends string>(options: readonly T[], value: unknown): value is T {
  return (options as readonly unknown[]).includes(value)
}

/** Undefined marks a value that is not a valid answer. */
function parseChoice<T extends string>(options: readonly T[], value: unknown): T | null | undefined {
  if (value === undefined || value === null) return null
  return isOneOf(options, value) ? value : undefined
}

export function parseChoices<T extends string>(options: readonly T[], value: unknown): T[] | undefined {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value) || value.length > options.length) return undefined
  return value.every((item) => isOneOf(options, item)) ? [...new Set(value)] : undefined
}

export function parseText(maxLength: number, value: unknown): string | undefined {
  if (value === undefined || value === null) return ''
  if (typeof value !== 'string') return undefined
  const text = value.replace(/\s+/g, ' ').trim()
  return text.length <= maxLength ? text : undefined
}

/** Checks untrusted input. Null means at least one answer is not valid. */
export function parseCourseAnswers(raw: unknown): CourseAnswers | null {
  if (raw === undefined || raw === null) return EMPTY_ANSWERS
  if (typeof raw !== 'object' || Array.isArray(raw)) return null
  const input = raw as Record<string, unknown>

  const moods = parseChoices(COURSE_MOODS, input.moods)
  const moodOther = parseText(MAX_OTHER_LENGTH, input.moodOther)
  const foods = parseChoices(COURSE_FOODS, input.foods)
  const foodOther = parseText(MAX_OTHER_LENGTH, input.foodOther)
  const budget = parseChoice(COURSE_BUDGETS, input.budget)
  const budgetOther = parseText(MAX_OTHER_LENGTH, input.budgetOther)
  const transport = parseChoice(COURSE_TRANSPORTS, input.transport)
  const transportOther = parseText(MAX_OTHER_LENGTH, input.transportOther)
  const timeSlot = parseChoice(COURSE_TIME_SLOTS, input.timeSlot)
  const area = parseText(MAX_AREA_LENGTH, input.area)
  const avoid = parseText(MAX_AVOID_LENGTH, input.avoid)
  const partnerAvoid = parseText(MAX_AVOID_LENGTH, input.partnerAvoid)
  if (
    moods === undefined ||
    moodOther === undefined ||
    foods === undefined ||
    foodOther === undefined ||
    budget === undefined ||
    budgetOther === undefined ||
    transport === undefined ||
    transportOther === undefined ||
    timeSlot === undefined ||
    area === undefined ||
    avoid === undefined ||
    partnerAvoid === undefined
  ) {
    return null
  }
  return {
    moods,
    moodOther,
    foods,
    foodOther,
    budget,
    budgetOther: budget !== null ? '' : budgetOther,
    transport,
    transportOther: transport !== null ? '' : transportOther,
    timeSlot,
    area,
    avoid,
    partnerAvoid,
  }
}

export function toPreferences(answers: DatePreferences): DatePreferences {
  const {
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
  return {
    moods,
    moodOther,
    foods,
    foodOther,
    avoid,
    budget,
    budgetOther,
    transport,
    transportOther,
  }
}
