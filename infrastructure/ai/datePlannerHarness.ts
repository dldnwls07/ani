import { COURSES_PER_RECOMMENDATION, DateCourse, lacksMeal } from '@/domain/course/entities/DateCourse'
import { buildCoursePrompt, CoursePromptInput } from '@/infrastructure/ai/coursePrompt'
import { PlannerError } from '@/infrastructure/ai/plannerError'
import { dropUnverifiableClaims, PlannerModel, text } from '@/infrastructure/ai/plannerModel'
import {
  createPlaceLookup,
  pickFittingStops,
  PlaceLookup,
  verifyStops,
} from '@/infrastructure/ai/stopVerifier'

const TOTAL_BUDGET_MS = 60000
/** Every attempt is a paid call. The Gemini client may add one on the fallback model. */
const MAX_ATTEMPTS = 2
/** With less free time than this, a single place is a fair course. */
const SHORT_DAY_MINUTES = 180

/** Its texts promise a meal that could not be found on the map. */
const withoutMealTexts = (course: DateCourse): DateCourse => ({
  ...course,
  theme: '',
  title: '추천 데이트 코스',
  description: '',
  reason: '지도에서 확인된 장소만 남겼어요.',
})

/** A course that visits nothing new is not another choice. */
const isCopy = (course: DateCourse, others: DateCourse[]) =>
  others.some(({ items }) =>
    course.items.every(({ place }) => items.some((other) => other.place === place))
  )

/** Keeps the real part of each proposed course, and the courses with enough of it. */
async function checkCourses(
  proposal: Record<string, unknown> | null,
  input: CoursePromptInput,
  minItems: number,
  lookUp: PlaceLookup,
  deadlineMs: number,
  problems: string[],
  courses: DateCourse[]
): Promise<void> {
  if (!proposal) problems.push('응답이 JSON 형식이 아닙니다.')
  const rawCourses = Array.isArray(proposal?.courses) ? proposal.courses : []
  // One after another, so the map services are not asked for dozens of places at once.
  for (const raw of rawCourses.slice(0, COURSES_PER_RECOMMENDATION)) {
    const rawCourse = raw as Record<string, unknown> | null
    const area = input.answers.area || text(rawCourse?.area)
    const stops = pickFittingStops(rawCourse?.items, input.freeRanges, problems)
    const items = await verifyStops(
      stops,
      lookUp,
      area,
      input.answers.area,
      deadlineMs,
      problems
    )
    const course: DateCourse = {
      theme: dropUnverifiableClaims(text(rawCourse?.theme)).slice(0, 12),
      title: dropUnverifiableClaims(text(rawCourse?.title)) || '추천 데이트 코스',
      description: dropUnverifiableClaims(text(rawCourse?.description)),
      reason: dropUnverifiableClaims(text(rawCourse?.reason)),
      area,
      items,
    }
    if (items.length >= minItems && !isCopy(course, courses)) courses.push(course)
  }
}

/**
 * One model call proposes the courses and code checks them: times, overlaps, real places, one area.
 * What fails is left out. If no course remains, or none has the food they asked for, the model gets
 * the reasons and one more try.
 */
export async function runDatePlannerHarness(
  model: PlannerModel,
  input: CoursePromptInput
): Promise<{ courses: DateCourse[] }> {
  const deadlineMs = Date.now() + TOTAL_BUDGET_MS
  const freeMinutes = input.freeRanges.reduce((sum, { start, end }) => sum + end - start, 0)
  const minItems = freeMinutes < SHORT_DAY_MINUTES ? 1 : 2
  const isMissingMeal = (course: DateCourse) => lacksMeal(course, input.answers.foods)

  const lookUp = createPlaceLookup(deadlineMs, input.preferredSource)
  const courses: DateCourse[] = []
  let feedback = ''
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    const problems: string[] = []
    try {
      const proposal = await model.ask(buildCoursePrompt(input, feedback), deadlineMs)
      await checkCourses(proposal, input, minItems, lookUp, deadlineMs, problems, courses)
    } catch (err: unknown) {
      // Courses already found are real, so keep them rather than discarding a good result.
      if (courses.length > 0) break
      throw err
    }
    if (courses.length > 0 && !courses.every(isMissingMeal)) break
    if (courses.length > 0) problems.push('먹고 싶은 음식을 파는 식당이 없습니다.')
    console.warn(`[DatePlanner] attempt ${attempt} kept ${courses.length} courses:`, problems)
    feedback = problems.join('\n') || '장소가 너무 적습니다.'
  }

  if (courses.length === 0) {
    throw new PlannerError(
      '지도에서 확인되는 장소로 코스를 만들지 못했어요. 지역이나 시간을 바꿔 보세요.',
      422
    )
  }
  return {
    courses: courses
      .sort((a, b) => Number(isMissingMeal(a)) - Number(isMissingMeal(b)))
      .slice(0, COURSES_PER_RECOMMENDATION)
      .map((course) => (isMissingMeal(course) ? withoutMealTexts(course) : course)),
  }
}
