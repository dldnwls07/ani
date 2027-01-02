import {
  assertGeminiConfigured,
  GeminiClientError,
  generateGeminiText,
} from '@/infrastructure/ai/geminiClient'
import { buildCoursePrompt, COURSE_PERSONA, CoursePromptInput } from '@/infrastructure/ai/coursePrompt'
import {
  getPlaceProviderStatus,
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

interface ProposedItem {
  start: number
  end: number
  place: string
  recommendation: string
  category: string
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
/** Every attempt is a paid call, so there is one retry and nothing else calls the model. */
const MAX_ATTEMPTS = 2
const MAX_PROPOSED_ITEMS = 6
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
const UNVERIFIABLE_CLAIM = /\d\s*(만|천)?\s*원|영업|휴무|예약|할인|웨이팅|평점|별점/

function dropUnverifiableClaims(value: string): string {
  return value
    .split(/(?<=[.!?])\s+/)
    .filter((sentence) => !UNVERIFIABLE_CLAIM.test(sentence))
    .join(' ')
}

/** The model wraps long forms and the two map services differ: 서울특별시 and 서울, 충청남도 and 충남. */
function getRegion({ address, roadAddress }: PlaceResult): string {
  const first = (roadAddress || address || '').trim().split(/\s+/)[0] ?? ''
  const long = /^(충청|전라|경상)([남북])도$/.exec(first)
  return long ? `${long[1][0]}${long[2]}` : first.slice(0, 2)
}

/** Keeps the proposed items whose times fit the free time and do not overlap. */
function pickFittingItems(
  rawItems: unknown,
  freeRanges: MinuteRange[],
  problems: string[]
): ProposedItem[] {
  const proposed: ProposedItem[] = []
  for (const raw of (Array.isArray(rawItems) ? rawItems : []).slice(0, MAX_PROPOSED_ITEMS)) {
    if (!raw || typeof raw !== 'object') continue
    const item = raw as Record<string, unknown>
    const place = text(item.place)
    const start = toMinutes(text(item.time))
    const end = toMinutes(text(item.endTime))
    if (!place || start === null || end === null || end <= start) {
      problems.push(`"${place || '이름 없음'}": 장소 이름이나 시간이 올바르지 않습니다.`)
      continue
    }
    const category = text(item.category).toUpperCase()
    proposed.push({
      start,
      end,
      place,
      recommendation: dropUnverifiableClaims(text(item.recommendation)),
      category: VALID_CATEGORIES.has(category) ? category : 'ETC',
    })
  }

  const fitting: ProposedItem[] = []
  for (const item of proposed.sort((a, b) => a.start - b.start)) {
    const previous = fitting[fitting.length - 1]
    if (!freeRanges.some((range) => item.start >= range.start && item.end <= range.end)) {
      problems.push(`"${item.place}": 비어 있는 시간을 벗어났습니다.`)
    } else if (previous && item.start < previous.end) {
      problems.push(`"${item.place}": 앞 장소와 시간이 겹칩니다.`)
    } else {
      fitting.push(item)
    }
  }
  return fitting
}

/** Keeps only places a map service knows. Nothing is replaced with a different place. */
async function verifyPlaces(
  items: ProposedItem[],
  area: string,
  deadlineMs: number,
  problems: string[]
): Promise<VerifiedDateItem[]> {
  const timeoutMs = Math.min(PLACE_TIMEOUT_MS, getRemainingMs(deadlineMs))
  const checks = await Promise.all(
    items.map(async (item) => ({ item, check: await verifySinglePlace(item.place, area, timeoutMs) }))
  )
  if (checks.length > 0 && checks.every(({ check }) => check.allProvidersFailed)) {
    throw checks.some(({ check }) => check.quotaExceeded)
      ? new PlannerError('장소 검색 API 한도를 초과했습니다. 잠시 후 다시 시도해 주세요.', 429)
      : new PlannerError('장소 검증 API 호출에 실패했습니다. 잠시 후 다시 시도해 주세요.', 503)
  }

  const verified: VerifiedDateItem[] = []
  let region: string | null = null
  for (const { item, check } of checks) {
    const { matched } = check
    if (!matched) {
      problems.push(`"${item.place}": 지도 검색에서 찾지 못했습니다.`)
      continue
    }
    if (verified.some(({ place }) => place === matched.name)) {
      problems.push(`"${item.place}": 같은 장소가 두 번 나왔습니다.`)
      continue
    }
    region ??= getRegion(matched)
    if (getRegion(matched) !== region) {
      problems.push(`"${item.place}": 다른 장소와 너무 멉니다.`)
      continue
    }
    verified.push({
      time: formatMinutes(item.start),
      endTime: formatMinutes(item.end),
      place: matched.name,
      recommendation: item.recommendation,
      category: item.category,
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
 * Items that fail are left out. If too few remain, the model gets the reasons and one more try.
 */
export async function runDatePlannerHarness(input: CoursePromptInput): Promise<{
  data: VerifiedDateProposal
  meta: { verified: true; attempts: number; duration: number }
}> {
  const startTime = Date.now()
  const deadlineMs = startTime + TOTAL_BUDGET_MS
  const freeMinutes = input.freeRanges.reduce((sum, { start, end }) => sum + end - start, 0)
  const minItems = freeMinutes < SHORT_DAY_MINUTES ? 1 : 2

  let feedback = ''
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    const proposal = await propose(input, feedback, deadlineMs)
    const problems: string[] = proposal ? [] : ['응답이 JSON 형식이 아닙니다.']
    const fitting = pickFittingItems(proposal?.items, input.freeRanges, problems)
    const area = input.answers.area || text(proposal?.area)
    const items = await verifyPlaces(fitting, area, deadlineMs, problems)

    if (items.length >= minItems) {
      return {
        data: {
          title: text(proposal?.title) || '추천 데이트 코스',
          description: dropUnverifiableClaims(text(proposal?.description)),
          reason: dropUnverifiableClaims(text(proposal?.reason)),
          items,
        },
        meta: { verified: true, attempts: attempt, duration: Date.now() - startTime },
      }
    }
    console.warn(`[DatePlanner] attempt ${attempt} kept ${items.length} places:`, problems)
    feedback = problems.join('\n') || '장소가 너무 적습니다.'
  }

  throw new PlannerError(
    '지도에서 확인되는 장소로 코스를 만들지 못했어요. 지역이나 시간을 바꿔 보세요.',
    422
  )
}
