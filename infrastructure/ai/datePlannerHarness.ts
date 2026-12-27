import { GoogleGenerativeAI } from '@google/generative-ai'
import {
  getPlaceProviderStatus,
  verifySinglePlace,
} from '@/infrastructure/places/placeValidator'

export interface BusySlot {
  time: string
  endTime: string
  location: string
  title: string
}

export interface VerifiedDateItem {
  time: string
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

export interface PlannerContract {
  targetArea: string
  mood: string
  availableTimeSlots: string[]
  constraints: string[]
  focusPoints: string[]
}

interface RawProposalItem {
  time?: unknown
  place?: unknown
  recommendation?: unknown
  category?: unknown
}

interface RawProposal {
  title?: unknown
  description?: unknown
  reason?: unknown
  items?: unknown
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
const PER_CALL_TIMEOUT_MS = 15000
const MAX_ITERATIONS = 2
const MIN_PASS_SCORE = 80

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

function getRemainingMs(deadlineMs: number): number {
  const remaining = deadlineMs - Date.now()
  if (remaining <= 0) {
    throw new PlannerError('추천 생성 시간이 초과되었습니다.', 504)
  }
  return remaining
}

async function callGemini(
  prompt: string,
  deadlineMs: number,
  jsonMode = false
): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY?.trim()
  if (!apiKey || apiKey === 'your-gemini-api-key' || apiKey.includes('your_')) {
    throw new PlannerError('Gemini API 키가 설정되지 않았습니다.', 503)
  }

  const remaining = getRemainingMs(deadlineMs)
  const timeoutMs = Math.min(PER_CALL_TIMEOUT_MS, remaining)
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  try {
    const genAI = new GoogleGenerativeAI(apiKey)
    const model = genAI.getGenerativeModel({
      model: 'gemini-2.5-flash',
      ...(jsonMode && {
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.7,
          topP: 0.8,
          topK: 40,
        },
      }),
    })

    const result = await model.generateContent(prompt, { signal: controller.signal })
    return result.response.text()
  } catch (err: unknown) {
    if (controller.signal.aborted) {
      throw new PlannerError('AI 응답 시간이 초과되었습니다.', 504)
    }
    console.error('[DatePlannerHarness] Gemini call failed:', err)
    throw new PlannerError('AI 응답 생성 중 오류가 발생했습니다.', 502)
  } finally {
    clearTimeout(timer)
  }
}

const MAX_PROPOSED_ITEMS = 10
const VALID_TIME_PATTERN = /^([01]?\d|2[0-3]):[0-5]\d$/

async function validatePlacesStrict(
  rawItems: RawProposalItem[],
  area: string,
  deadlineMs: number
): Promise<{
  verifiedItems: VerifiedDateItem[]
  report: string
  quotaExceeded: boolean
  allProvidersFailed: boolean
}> {
  const cappedItems = rawItems.slice(0, MAX_PROPOSED_ITEMS)
  const verifiedItems: VerifiedDateItem[] = []
  const reportLines: string[] = [`[Place Validator] 검증 대상: ${cappedItems.length}개 장소`]
  let anyQuotaExceeded = false
  let checkedCount = 0
  let failureCount = 0

  for (const raw of cappedItems) {
    const placeName = typeof raw.place === 'string' ? raw.place.trim() : ''
    const time = typeof raw.time === 'string' ? raw.time.trim() : ''
    const recommendation =
      typeof raw.recommendation === 'string' ? raw.recommendation.trim() : ''
    const rawCat = typeof raw.category === 'string' ? raw.category.trim().toUpperCase() : 'ETC'
    const category = VALID_CATEGORIES.has(rawCat) ? rawCat : 'ETC'

    if (!placeName || !VALID_TIME_PATTERN.test(time)) {
      reportLines.push(`  SKIP invalid item (${placeName || 'empty'})`)
      continue
    }

    checkedCount += 1
    const timeoutMs = Math.min(6000, getRemainingMs(deadlineMs))
    const verification = await verifySinglePlace(placeName, area, timeoutMs)

    if (verification.quotaExceeded) anyQuotaExceeded = true
    if (verification.allProvidersFailed) failureCount += 1

    if (verification.matched) {
      verifiedItems.push({
        time,
        place: verification.matched.name,
        recommendation,
        category,
        address: verification.matched.roadAddress || verification.matched.address,
        mapUrl: verification.matched.mapUrl,
        source: verification.matched.source,
        verified: true,
        isAI: true,
      })
      reportLines.push(
        `  VERIFIED "${placeName}" -> "${verification.matched.name}" (${verification.matched.source})`
      )
    } else {
      // Strictly exclude unverified/mismatched places; never substitute unrelated results
      reportLines.push(`  EXCLUDED "${placeName}" (no verified match)`)
    }
  }

  return {
    verifiedItems,
    report: reportLines.join('\n'),
    quotaExceeded: anyQuotaExceeded,
    allProvidersFailed: checkedCount > 0 && failureCount === checkedCount,
  }
}

async function runPlanner(
  busySlots: BusySlot[],
  wishlistTags: string[],
  targetDate: string,
  deadlineMs: number
): Promise<PlannerContract> {
  const locationContext = busySlots.map((s) => s.location || s.title).filter(Boolean).join(', ')
  const busyContext = busySlots.map((s) => `${s.time}~${s.endTime} ${s.title}`).join(', ')

  const prompt = `
당신은 커플 데이트 서비스의 전략 Planner입니다.

[컨텍스트]
- 날짜: ${targetDate}
- 기존 일정(점유 시간): ${busyContext || '없음'}
- 사용자가 입력한 실제 장소/일정명: ${locationContext || '특정 장소 없음'}
- 커플 취향: ${wishlistTags.join(', ') || '일반적인 데이트'}

[임무]
기존 일정과 겹치지 않는 빈 시간대와 구체적인 지역명(targetArea)을 포함한 전략 계약서를 JSON으로 작성하세요.
{
  "targetArea": "구체적인 지역명 (예: 서울 성수동)",
  "mood": "데이트 분위기",
  "availableTimeSlots": ["HH:mm~HH:mm"],
  "constraints": ["제약 조건"],
  "focusPoints": ["핵심 포인트"]
}
JSON만 반환하세요.`

  const raw = await callGemini(prompt, deadlineMs, true)
  const parsed = extractJSON(raw)
  return {
    targetArea: typeof parsed?.targetArea === 'string' ? parsed.targetArea : '서울',
    mood: typeof parsed?.mood === 'string' ? parsed.mood : '로맨틱',
    availableTimeSlots: Array.isArray(parsed?.availableTimeSlots)
      ? parsed.availableTimeSlots.filter((x): x is string => typeof x === 'string')
      : [],
    constraints: Array.isArray(parsed?.constraints)
      ? parsed.constraints.filter((x): x is string => typeof x === 'string')
      : [],
    focusPoints: Array.isArray(parsed?.focusPoints)
      ? parsed.focusPoints.filter((x): x is string => typeof x === 'string')
      : [],
  }
}

async function runGenerator(
  contract: PlannerContract,
  busySlots: BusySlot[],
  feedback: string,
  deadlineMs: number
): Promise<RawProposal> {
  const busyContext = busySlots.map((s) => `${s.time}~${s.endTime} ${s.title}`).join(', ')

  const prompt = `
데이트 코스 마스터로서 다음 계약서와 점유된 시간을 피해 최적의 일정을 생성하세요.
${feedback ? `\n[이전 피드백 반영]\n${feedback}\n` : ''}

[계약서]
${JSON.stringify(contract, null, 2)}

[기존 점유 시간 (추천 금지)]
${busyContext || '없음'}

[임무]
1. 네이버 지도, 카카오맵에서 실제로 검색되는 공식 상호명만 제안하세요.
2. 기존 점유 시간과 겹치지 않게 짜세요.

[응답 형식 JSON]
{
  "title": "코스 제목",
  "description": "요약 설명",
  "reason": "추천 이유",
  "items": [
    {
      "time": "HH:mm",
      "place": "장소 공식 상호명",
      "recommendation": "활동 추천 문구",
      "category": "RESTAURANT | CAFE | WALK | EXHIBITION | ETC"
    }
  ]
}`

  const raw = await callGemini(prompt, deadlineMs, true)
  const parsed = extractJSON(raw)
  if (!parsed) {
    throw new PlannerError('AI가 올바른 코스 형식을 생성하지 못했습니다.', 502)
  }
  return parsed as RawProposal
}

async function runEvaluator(
  proposal: VerifiedDateProposal,
  contract: PlannerContract,
  busySlots: BusySlot[],
  validationReport: string,
  deadlineMs: number
): Promise<{ pass: boolean; score: number; critique: string }> {
  const busyContext = busySlots.map((s) => `${s.time}~${s.endTime} ${s.title}`).join(', ')

  const prompt = `
검증 전문가로서 제안된 코스를 평가하세요.
1. 기존 점유 시간(${busyContext || '없음'}) 중복 여부
2. 장소 검증 보고서 확인
3. targetArea 및 동선 타당성

[Place Validator 보고서]
${validationReport}

[제안서]
${JSON.stringify(proposal, null, 2)}

[기준 계약서]
${JSON.stringify(contract, null, 2)}

응답 JSON:
{
  "pass": true/false,
  "score": 0-100,
  "critique": "구체적 피드백"
}`

  const raw = await callGemini(prompt, deadlineMs, true)
  const res = extractJSON(raw)
  if (!res) {
    return { pass: false, score: 0, critique: '평가 응답 파싱 실패' }
  }
  return {
    pass: res.pass === true,
    score: Number(res.score) || 0,
    critique: typeof res.critique === 'string' ? res.critique : '',
  }
}

/**
 * Critic step ONLY refines copy (title, reason, and per-index recommendation text).
 * Verified place names, times, addresses, categories, map URLs, and item count are immutable.
 */
async function runCriticCopyOnly(
  proposal: VerifiedDateProposal,
  deadlineMs: number
): Promise<VerifiedDateProposal> {
  const prompt = `
제안된 데이트 코스의 문구만 더 다정하고 자연스럽게 다듬어 주세요.
장소명, 주소, 시간, 개수는 절대 바꾸지 말고 아래 JSON 형식으로 문구만 반환하세요.

[제안서]
${JSON.stringify(proposal, null, 2)}

응답 JSON:
{
  "title": "다듬은 제목",
  "reason": "다듬은 추천 이유",
  "recommendations": ["항목 0의 다듬은 추천 문구", ...]
}`

  try {
    const raw = await callGemini(prompt, deadlineMs, true)
    const parsed = extractJSON(raw)
    if (!parsed) return proposal

    const refinedRecs = Array.isArray(parsed.recommendations)
      ? parsed.recommendations
      : Array.isArray(parsed.items) && parsed.items.length === proposal.items.length
        ? parsed.items.map((item) =>
            item && typeof item === 'object' && 'recommendation' in item
              ? (item as { recommendation?: unknown }).recommendation
              : undefined
          )
        : []

    return {
      title:
        typeof parsed.title === 'string' && parsed.title.trim()
          ? parsed.title.trim()
          : proposal.title,
      description: proposal.description,
      reason:
        typeof parsed.reason === 'string' && parsed.reason.trim()
          ? parsed.reason.trim()
          : proposal.reason,
      // Strictly preserve every verified place's identity, time, address, category, source, mapUrl
      items: proposal.items.map((verifiedItem, idx) => {
        const candidateRec = refinedRecs[idx]
        return {
          ...verifiedItem,
          recommendation:
            typeof candidateRec === 'string' && candidateRec.trim()
              ? candidateRec.trim()
              : verifiedItem.recommendation,
        }
      }),
    }
  } catch {
    // Copy polish is optional; preserve verified proposal on polish error
    return proposal
  }
}

export async function runDatePlannerHarness(input: {
  busySlots: BusySlot[]
  wishlistTags: string[]
  targetDate: string
}): Promise<{
  data: VerifiedDateProposal
  meta: {
    iterations: number
    verified: boolean
    score: number
    engine: string
    duration: number
    placeValidation: { enabled: boolean; report: string }
  }
}> {
  const startTime = Date.now()
  const deadlineMs = startTime + TOTAL_BUDGET_MS

  const providerStatus = getPlaceProviderStatus()
  if (!providerStatus.anyConfigured) {
    throw new PlannerError(
      '장소 검증 API 키(NAVER 또는 KAKAO)가 설정되지 않아 추천을 진행할 수 없습니다.',
      503
    )
  }

  const contract = await runPlanner(input.busySlots, input.wishlistTags, input.targetDate, deadlineMs)
  const targetArea = contract.targetArea

  let bestVerifiedProposal: VerifiedDateProposal | null = null
  let bestScore = -1
  let passedEvaluation = false
  let iterations = 0
  let lastCritique = ''
  let lastValidationReport = ''
  let lastQuotaExceeded = false
  let lastAllProvidersFailed = false

  while (iterations < MAX_ITERATIONS) {
    getRemainingMs(deadlineMs)
    iterations += 1

    const rawProposal = await runGenerator(contract, input.busySlots, lastCritique, deadlineMs)
    const rawItems = Array.isArray(rawProposal.items)
      ? (rawProposal.items as RawProposalItem[])
      : []

    const validation = await validatePlacesStrict(rawItems, targetArea, deadlineMs)
    lastValidationReport = validation.report
    lastQuotaExceeded = validation.quotaExceeded
    lastAllProvidersFailed = validation.allProvidersFailed

    if (validation.allProvidersFailed) {
      if (validation.quotaExceeded) {
        throw new PlannerError('장소 검색 API 한도를 초과했습니다. 잠시 후 다시 시도해 주세요.', 429)
      }
      throw new PlannerError('장소 검증 API 호출에 실패했습니다. 잠시 후 다시 시도해 주세요.', 503)
    }

    if (validation.verifiedItems.length === 0) {
      lastCritique = '제안된 장소 중 실제 검색으로 확인된 장소가 없습니다. 실제 유명 상호명으로 다시 제안하세요.'
      continue
    }

    const candidateProposal: VerifiedDateProposal = {
      title: typeof rawProposal.title === 'string' && rawProposal.title.trim() ? rawProposal.title.trim() : '추천 데이트 코스',
      description: typeof rawProposal.description === 'string' ? rawProposal.description.trim() : '',
      reason: typeof rawProposal.reason === 'string' ? rawProposal.reason.trim() : '',
      items: validation.verifiedItems,
    }

    const evaluation = await runEvaluator(
      candidateProposal,
      contract,
      input.busySlots,
      validation.report,
      deadlineMs
    )

    if (evaluation.score > bestScore) {
      bestScore = evaluation.score
      bestVerifiedProposal = candidateProposal
    }

    if (evaluation.pass && evaluation.score >= MIN_PASS_SCORE) {
      passedEvaluation = true
      bestVerifiedProposal = candidateProposal
      bestScore = evaluation.score
      break
    }

    lastCritique = evaluation.critique
  }

  if (!bestVerifiedProposal || bestVerifiedProposal.items.length === 0) {
    if (lastQuotaExceeded) {
      throw new PlannerError('장소 검색 API 한도를 초과했습니다. 잠시 후 다시 시도해 주세요.', 429)
    }
    if (lastAllProvidersFailed) {
      throw new PlannerError('장소 검증 API 호출에 실패했습니다.', 503)
    }
    throw new PlannerError('실제 존재하는 검증된 장소를 찾지 못했습니다. 다시 시도해 주세요.', 422)
  }

  if (!passedEvaluation) {
    throw new PlannerError(
      `추천 코스가 품질 기준을 통과하지 못했습니다 (점수: ${Math.max(0, bestScore)}점). 다시 시도해 주세요.`,
      422
    )
  }

  const polishedProposal = await runCriticCopyOnly(bestVerifiedProposal, deadlineMs)

  return {
    data: polishedProposal,
    meta: {
      iterations,
      verified: true,
      score: bestScore,
      engine: 'gemini-2.5-flash-pgvec-v3',
      duration: Date.now() - startTime,
      placeValidation: {
        enabled: providerStatus.anyConfigured,
        report: lastValidationReport,
      },
    },
  }
}
