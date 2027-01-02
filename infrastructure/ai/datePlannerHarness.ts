import {
  assertGeminiConfigured,
  GeminiClientError,
  generateGeminiText,
} from '@/infrastructure/ai/geminiClient'
import { buildCoursePrompt, COURSE_PERSONA, CoursePromptInput } from '@/infrastructure/ai/coursePrompt'
import { isInArea, keepOneArea } from '@/infrastructure/places/courseArea'
import {
  getPlaceProviderStatus,
  PlaceCheck,
  PlaceResult,
  verifySinglePlace,
} from '@/infrastructure/places/placeValidator'
import { formatMinutes, MinuteRange, toMinutes } from '@/domain/course/utils/freeTime'

export interface VerifiedDateItem {
  time: string
  endTime: string
  place: string
  recommendation: string
  category: string
  address: string
  mapUrl?: string
  source: 'naver' | 'kakao'
  verified: true
  isAI: true
}

export interface VerifiedDateProposal {
  title: string
  description: string
  reason: string
  items: VerifiedDateItem[]
}

interface PlaceOption {
  place: string
  recommendation: string
  category: string
}

/** A time of the day and places that could fill it, the preferred one first. */
interface ProposedStop {
  start: number
  end: number
  options: PlaceOption[]
}

export class PlannerError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number
  ) {
    super(message)
    this.name = 'PlannerError'
  }
}

const VALID_CATEGORIES = new Set(['RESTAURANT', 'CAFE', 'WALK', 'EXHIBITION', 'ETC'])
const TOTAL_BUDGET_MS = 45000
const PER_CALL_TIMEOUT_MS = 20000
/** Every attempt is a paid call. The Gemini client may add one on the fallback model. */
const MAX_ATTEMPTS = 2
const DEFAULT_TITLE = '추천 데이트 코스'
const MAX_STOPS = 6
const MAX_OPTIONS = 3
const PLACE_TIMEOUT_MS = 6000
/** With less free time than this, a single place is a fair course. */
const SHORT_DAY_MINUTES = 180

export function extractJSON(text: string): Record<string, unknown> | null {
  if (!text) return null
  const codeBlockMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/)
  const targetText = codeBlockMatch ? codeBlockMatch[1].trim() : text.trim()

  try {
    const parsed: unknown = JSON.parse(targetText)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null
  } catch {
    const firstBrace = targetText.indexOf('{')
    const lastBrace = targetText.lastIndexOf('}')
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        const parsed: unknown = JSON.parse(targetText.slice(firstBrace, lastBrace + 1))
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
          ? (parsed as Record<string, unknown>)
          : null
      } catch {
        return null
      }
    }
  }
  return null
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

/** Things no search result confirms, which the model is told to leave out but sometimes writes. */
const UNVERIFIABLE_CLAIM = /\d\s*(만|천)?\s*원|영업|휴무|예약|할인|웨이팅|평점|별점|붐비|(?<![북남])한산|한적|줄 서/

function dropUnverifiableClaims(value: string): string {
  return value
    .split(/(?<=[.!?])\s+/)
    .filter((sentence) => !UNVERIFIABLE_CLAIM.test(sentence))
    .join(' ')
}

function parseOptions(raw: unknown): PlaceOption[] {
  return (Array.isArray(raw) ? raw : [])
    .slice(0, MAX_OPTIONS)
    .map((option: Record<string, unknown> | null) => {
      const category = text(option?.category).toUpperCase()
      return {
        place: text(option?.place),
        recommendation: dropUnverifiableClaims(text(option?.recommendation)),
        category: VALID_CATEGORIES.has(category) ? category : 'ETC',
      }
    })
    .filter(({ place }) => place)
}

/** Keeps the proposed stops whose times fit the free time and do not overlap. */
function pickFittingStops(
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

const NOT_FOUND: PlaceCheck = { matched: null, quotaExceeded: false, allProvidersFailed: false }

interface FoundOption {
  option: PlaceOption
  check: PlaceCheck
}

/** Looks the options up in order until one is on the map and, if possible, in the requested area. */
async function findFirstOption(
  { options }: ProposedStop,
  area: string,
  requestedArea: string,
  deadlineMs: number,
  problems: string[]
): Promise<FoundOption> {
  let elsewhere: FoundOption | null = null
  let last: FoundOption = { option: options[0], check: NOT_FOUND }
  for (const option of options) {
    last = { option, check: await lookUp(option) }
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

  async function lookUp({ place }: PlaceOption): Promise<PlaceCheck> {
    const timeoutMs = Math.min(PLACE_TIMEOUT_MS, deadlineMs - Date.now())
    // Out of time only loses this stop. The ones already found still make a course.
    return timeoutMs > 0
      ? verifySinglePlace(place, area, timeoutMs)
      : { ...NOT_FOUND, allProvidersFailed: true }
  }
}

/** Fills each stop with a real place. Nothing the model did not propose is put in. */
async function verifyStops(
  stops: ProposedStop[],
  area: string,
  requestedArea: string,
  deadlineMs: number,
  problems: string[]
): Promise<VerifiedDateItem[]> {
  const found = await Promise.all(
    stops.map(async (stop) => ({
      stop,
      ...(await findFirstOption(stop, area, requestedArea, deadlineMs, problems)),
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
  const verified: VerifiedDateItem[] = []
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
    verified.push({
      time: formatMinutes(stop.start),
      endTime: formatMinutes(stop.end),
      place: matched.name,
      recommendation: option.recommendation,
      category: option.category,
      address: matched.roadAddress || matched.address,
      mapUrl: matched.mapUrl,
      source: matched.source,
      verified: true,
      isAI: true,
    })
  }
  return verified
}

function getRemainingMs(deadlineMs: number): number {
  const remaining = deadlineMs - Date.now()
  if (remaining <= 0) {
    throw new PlannerError('추천 생성 시간이 초과되었습니다.', 504)
  }
  return remaining
}

async function propose(
  input: CoursePromptInput,
  feedback: string,
  deadlineMs: number
): Promise<Record<string, unknown> | null> {
  try {
    return extractJSON(
      await generateGeminiText({
        contents: buildCoursePrompt(input, feedback),
        systemInstruction: COURSE_PERSONA,
        jsonMode: true,
        timeoutMs: Math.min(PER_CALL_TIMEOUT_MS, getRemainingMs(deadlineMs)),
      })
    )
  } catch (err: unknown) {
    if (err instanceof GeminiClientError) throw new PlannerError(err.message, err.statusCode)
    throw err
  }
}

/** Fails before anything is counted or paid for when the server cannot make a course at all. */
export function assertPlannerConfigured(): void {
  if (!getPlaceProviderStatus().anyConfigured) {
    throw new PlannerError(
      '장소 검증 API 키(NAVER 또는 KAKAO)가 설정되지 않아 추천을 진행할 수 없습니다.',
      503
    )
  }
  try {
    assertGeminiConfigured()
  } catch (err: unknown) {
    if (err instanceof GeminiClientError) throw new PlannerError(err.message, err.statusCode)
    throw err
  }
}

/**
 * One model call proposes a course and code checks it: times, overlaps, real places, one region.
 * Stops that fail are left out. If too few remain, or none of the food they asked for, the model
 * gets the reasons and one more try.
 */
export async function runDatePlannerHarness(input: CoursePromptInput): Promise<{
  data: VerifiedDateProposal
  meta: { verified: true; attempts: number; duration: number }
}> {
  const startTime = Date.now()
  const deadlineMs = startTime + TOTAL_BUDGET_MS
  const freeMinutes = input.freeRanges.reduce((sum, { start, end }) => sum + end - start, 0)
  const minItems = freeMinutes < SHORT_DAY_MINUTES ? 1 : 2

  const wantsMeal = input.answers.foods.some((food) => food !== 'DESSERT')

  let feedback = ''
  let usable: VerifiedDateProposal | null = null
  let attempts = 0
  while (attempts < MAX_ATTEMPTS) {
    attempts += 1
    let proposal: Record<string, unknown> | null
    const problems: string[] = []
    let items: VerifiedDateItem[]
    try {
      proposal = await propose(input, feedback, deadlineMs)
      if (!proposal) problems.push('응답이 JSON 형식이 아닙니다.')
      const fitting = pickFittingStops(proposal?.items, input.freeRanges, problems)
      const area = input.answers.area || text(proposal?.area)
      items = await verifyStops(fitting, area, input.answers.area, deadlineMs, problems)
    } catch (err: unknown) {
      // The first course lacked a meal but is real. It beats an error the user has paid a use for.
      if (usable) break
      throw err
    }

    const hasMeal = items.some(({ category }) => category === 'RESTAURANT')
    if (items.length >= minItems && (!usable || hasMeal)) {
      usable = {
        title: dropUnverifiableClaims(text(proposal?.title)) || DEFAULT_TITLE,
        description: dropUnverifiableClaims(text(proposal?.description)),
        reason: dropUnverifiableClaims(text(proposal?.reason)),
        items,
      }
      if (hasMeal || !wantsMeal) break
      // The model wrote its texts believing the meal was in.
      usable.title = DEFAULT_TITLE
      usable.description = ''
      usable.reason = '고른 음식을 파는 곳은 지도에서 확인하지 못해 빠졌어요. 식당은 따로 정해 주세요.'
      problems.push('먹고 싶은 음식을 파는 식당이 없습니다.')
    }
    console.warn(`[DatePlanner] attempt ${attempts} kept ${items.length} places:`, problems)
    feedback = problems.join('\n') || '장소가 너무 적습니다.'
  }

  if (usable) {
    return {
      data: usable,
      meta: { verified: true, attempts, duration: Date.now() - startTime },
    }
  }
  throw new PlannerError(
    '지도에서 확인되는 장소로 코스를 만들지 못했어요. 지역이나 시간을 바꿔 보세요.',
    422
  )
}
