import type { DateCourseItem } from '@/domain/course/entities/DateCourse'
import { formatMinutes, MinuteRange, toMinutes } from '@/domain/course/utils/freeTime'
import { PlannerError } from '@/infrastructure/ai/plannerError'
import { getRemainingMs, parseOptions, PlaceOption, text } from '@/infrastructure/ai/plannerModel'
import { isInArea, keepOneArea } from '@/infrastructure/places/courseArea'
import { PlaceResult, toPlace } from '@/infrastructure/places/placeSearch'
import { PlaceCheck, verifySinglePlace } from '@/infrastructure/places/placeValidator'

const MAX_STOPS = 6
const PLACE_TIMEOUT_MS = 6000

/** A time of the day and places that could fill it, the preferred one first. */
interface ProposedStop {
  start: number
  end: number
  options: PlaceOption[]
}

/** Keeps the proposed stops whose times fit the free time and do not overlap. */
export function pickFittingStops(
  rawItems: unknown,
  freeRanges: MinuteRange[],
  problems: string[]
): ProposedStop[] {
  const proposed: ProposedStop[] = []
  for (const raw of (Array.isArray(rawItems) ? rawItems : []).slice(0, MAX_STOPS)) {
    const item = raw as Record<string, unknown> | null
    const start = toMinutes(text(item?.time))
    const end = toMinutes(text(item?.endTime))
    const options = parseOptions(item?.options)
    if (options.length === 0 || start === null || end === null || end <= start) {
      problems.push(`${text(item?.time) || '시간 없음'}: 장소나 시간이 올바르지 않습니다.`)
      continue
    }
    proposed.push({ start, end, options })
  }

  const fitting: ProposedStop[] = []
  for (const stop of proposed.sort((a, b) => a.start - b.start)) {
    const previous = fitting[fitting.length - 1]
    const name = `${formatMinutes(stop.start)} "${stop.options[0].place}"`
    if (!freeRanges.some((range) => stop.start >= range.start && stop.end <= range.end)) {
      problems.push(`${name}: 비어 있는 시간을 벗어났습니다.`)
    } else if (previous && stop.start < previous.end) {
      problems.push(`${name}: 앞 순서와 시간이 겹칩니다.`)
    } else {
      fitting.push(stop)
    }
  }
  return fitting
}

export type PlaceLookup = (place: string, area: string) => Promise<PlaceCheck>

/** Asks the map services once for each name in an area, however many courses mention it. */
export function createPlaceLookup(
  deadlineMs: number,
  preferredSource?: 'naver' | 'kakao'
): PlaceLookup {
  const checks = new Map<string, Promise<PlaceCheck>>()
  return (place, area) => {
    const key = `${area}\n${place}`
    const timeoutMs = Math.min(PLACE_TIMEOUT_MS, deadlineMs - Date.now())
    // Out of time only loses this stop. The ones already found still make a course.
    const check =
      checks.get(key) ??
      (timeoutMs > 0
        ? verifySinglePlace(place, area, timeoutMs, preferredSource)
        : Promise.resolve({ ...NOT_FOUND, allProvidersFailed: true }))
    checks.set(key, check)
    return check
  }
}

export function toCourseItem(
  { start, end }: { start: number; end: number },
  option: PlaceOption,
  matched: PlaceResult
): DateCourseItem {
  const { name, ...place } = toPlace(matched)
  return {
    ...place,
    time: formatMinutes(start),
    endTime: formatMinutes(end),
    place: name,
    proposedName: option.place,
    recommendation: option.recommendation,
    category: option.category,
    verified: true,
  }
}

const NOT_FOUND: PlaceCheck = { matched: null, quotaExceeded: false, allProvidersFailed: false }

interface FoundOption {
  option: PlaceOption
  check: PlaceCheck
}

/** Looks the options up in order until one is on the map and, if possible, in the requested area. */
async function findFirstOption(
  { options }: ProposedStop,
  lookUp: PlaceLookup,
  area: string,
  requestedArea: string,
  problems: string[]
): Promise<FoundOption> {
  let elsewhere: FoundOption | null = null
  let last: FoundOption = { option: options[0], check: NOT_FOUND }
  for (const option of options) {
    last = { option, check: await lookUp(option.place, area) }
    const { matched, allProvidersFailed } = last.check
    if (allProvidersFailed) break
    if (!matched) {
      // Only our own proposal goes back to the model. Kakao does not allow passing its results on.
      problems.push(`"${option.place}": 지도 검색에서 찾지 못했습니다.`)
    } else if (isInArea(matched, requestedArea)) {
      return last
    } else {
      elsewhere ??= last
    }
  }
  return elsewhere ?? last
}

/** Fills each stop with a real place. Nothing the model did not propose is put in. */
export async function verifyStops(
  stops: ProposedStop[],
  lookUp: PlaceLookup,
  area: string,
  requestedArea: string,
  deadlineMs: number,
  problems: string[]
): Promise<DateCourseItem[]> {
  const found = await Promise.all(
    stops.map(async (stop) => ({
      stop,
      ...(await findFirstOption(stop, lookUp, area, requestedArea, problems)),
    }))
  )
  if (found.length > 0 && found.every(({ check }) => check.allProvidersFailed)) {
    // Says so when it was time that ran out, not the map services.
    getRemainingMs(deadlineMs)
    throw found.some(({ check }) => check.quotaExceeded)
      ? new PlannerError('장소 검색 API 한도를 초과했습니다. 잠시 후 다시 시도해 주세요.', 429)
      : new PlannerError('장소 검증 API 호출에 실패했습니다. 잠시 후 다시 시도해 주세요.', 503)
  }

  const places = found.map(({ check }) => check.matched).filter((p): p is PlaceResult => p !== null)
  const nearby = new Set(keepOneArea(places, requestedArea))
  const verified: DateCourseItem[] = []
  for (const { stop, option, check } of found) {
    const { matched } = check
    if (!matched) continue
    if (verified.some(({ place }) => place === matched.name)) {
      problems.push(`"${option.place}": 같은 장소가 두 번 나왔습니다.`)
      continue
    }
    if (!nearby.has(matched)) {
      problems.push(`"${option.place}": 고른 지역이 아니거나 다른 장소와 너무 멉니다.`)
      continue
    }
    verified.push(toCourseItem(stop, option, matched))
  }
  return verified
}

