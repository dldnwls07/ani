import type { CourseAnswers } from '@/domain/course/entities/CourseAnswers'
import { DateCourseItem, getDistanceKm, SwapWish } from '@/domain/course/entities/DateCourse'
import { toMinutes } from '@/domain/course/utils/freeTime'
import { buildSwapPrompt, PromptStop } from '@/infrastructure/ai/coursePrompt'
import { PlannerError } from '@/infrastructure/ai/plannerError'
import { parseOptions, PlannerModel } from '@/infrastructure/ai/plannerModel'
import { createPlaceLookup, toCourseItem } from '@/infrastructure/ai/stopVerifier'
import { isInArea, keepOneArea } from '@/infrastructure/places/courseArea'

const TOTAL_BUDGET_MS = 35000
/** Models often name places that do not exist, and looking one up costs nothing. */
const MAX_OPTIONS = 8
/** Farther than this from the other stops is not the same outing. */
const MAX_DISTANCE_KM = { WALK: 2, TRANSIT: 6, CAR: 20 }

export type CourseStop = Pick<
  DateCourseItem,
  'time' | 'endTime' | 'place' | 'proposedName' | 'category' | 'lat' | 'lng'
>

export interface SwapInput {
  area: string
  target: CourseStop
  others: CourseStop[]
  wish: SwapWish
  answers: CourseAnswers
  preferredSource?: 'naver' | 'kakao'
}

const toPromptStop = ({ time, category, proposedName }: CourseStop): PromptStop => ({
  time,
  category,
  name: proposedName,
})

/** Mean distance to some stops. Null when the map gave no position. */
function getMeanDistance(
  place: Partial<Record<'lat' | 'lng', number>>,
  stops: CourseStop[]
): number | null {
  const distances = stops.map((stop) => getDistanceKm(place, stop)).filter((d) => d !== null)
  return distances.length > 0 ? distances.reduce((sum, d) => sum + d, 0) / distances.length : null
}

/** One model call suggests other places for a stop, and code picks a real one that fits. */
export async function swapStop(model: PlannerModel, input: SwapInput): Promise<DateCourseItem> {
  const { area, target, others, wish, answers, preferredSource } = input
  const deadlineMs = Date.now() + TOTAL_BUDGET_MS
  const reply = await model.ask(
    buildSwapPrompt({
      area,
      target: toPromptStop(target),
      others: others.map(toPromptStop),
      wish,
      answers,
    }),
    deadlineMs
  )
  const lookUp = createPlaceLookup(deadlineMs, preferredSource)
  const options = parseOptions(reply?.options, MAX_OPTIONS)
  const checks = await Promise.all(options.map(({ place }) => lookUp(place, area)))
  if (checks.length > 0 && checks.every(({ allProvidersFailed }) => allProvidersFailed)) {
    throw new PlannerError('장소 검색에 실패했습니다. 잠시 후 다시 시도해 주세요.', 503)
  }

  const taken = new Set([target, ...others].map(({ place }) => place))
  const matches = checks.map(({ matched }) => matched).filter((place) => place !== null)
  // The area they typed is a promise. One the model chose is only as good as the distance.
  const inArea = new Set(answers.area ? keepOneArea(matches, answers.area) : matches)
  // A single stop has no others to stay near, so the place it replaces says where the date is.
  const neighbors = others.length > 0 ? others : [target]
  const maxDistance = MAX_DISTANCE_KM[answers.transport ?? 'TRANSIT']
  const candidates = options
    .map((option, index) => ({ option, matched: checks[index].matched }))
    .flatMap(({ option, matched }) =>
      matched && inArea.has(matched) && !taken.has(matched.name)
        ? [{ option, matched, distance: getMeanDistance(matched, neighbors) }]
        : []
    )
    .filter(({ matched, distance }) =>
      distance === null ? isInArea(matched, area) : distance <= maxDistance
    )

  const wantsCloser = wish.reasons.includes('CLOSER')
  // Measured here: the model cannot know distances.
  const current = getMeanDistance(target, neighbors)
  const fitting = wantsCloser
    ? candidates
        .filter(({ distance }) => distance !== null && (current === null || distance < current))
        .sort((a, b) => (a.distance ?? 0) - (b.distance ?? 0))
    : candidates

  const best = fitting[0]
  const start = toMinutes(target.time)
  const end = toMinutes(target.endTime ?? '')
  if (!best || start === null || end === null) {
    throw new PlannerError(
      wantsCloser
        ? '지도에서 확인되는 더 가까운 곳을 찾지 못했어요.'
        : '지도에서 확인되는 알맞은 곳을 찾지 못했어요. 아래 목록에서 골라 보세요.',
      422
    )
  }
  return toCourseItem({ start, end }, best.option, best.matched)
}
