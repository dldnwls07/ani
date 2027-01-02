import { COURSE_PERSONA } from '@/infrastructure/ai/coursePrompt'
import {
  assertGeminiConfigured,
  GeminiClientError,
  generateGeminiText,
} from '@/infrastructure/ai/geminiClient'
import { PlannerError } from '@/infrastructure/ai/plannerError'
import { getPlaceProviderStatus } from '@/infrastructure/places/placeValidator'

const PER_CALL_TIMEOUT_MS = 30000
const MAX_OPTIONS = 3
const VALID_CATEGORIES = new Set(['RESTAURANT', 'CAFE', 'WALK', 'EXHIBITION', 'ETC'])

/** A place the model suggests. Nothing is known about it yet. */
export interface PlaceOption {
  place: string
  recommendation: string
  category: string
}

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

export function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

/** Things no search result confirms, which the model is told to leave out but sometimes writes. */
const UNVERIFIABLE_CLAIM = /\d\s*(만|천)?\s*원|영업|휴무|예약|할인|웨이팅|평점|별점|붐비|(?<![북남])한산|한적|줄 서/

export function dropUnverifiableClaims(value: string): string {
  return value
    .split(/(?<=[.!?])\s+/)
    .filter((sentence) => !UNVERIFIABLE_CLAIM.test(sentence))
    .join(' ')
}

export function parseOptions(raw: unknown, maxOptions = MAX_OPTIONS): PlaceOption[] {
  return (Array.isArray(raw) ? raw : [])
    .slice(0, maxOptions)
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

export function getRemainingMs(deadlineMs: number): number {
  const remaining = deadlineMs - Date.now()
  if (remaining <= 0) {
    throw new PlannerError('추천 생성 시간이 초과되었습니다.', 504)
  }
  return remaining
}

/** Null when the reply is not JSON. */
export async function askModel(
  contents: string,
  deadlineMs: number
): Promise<Record<string, unknown> | null> {
  try {
    return extractJSON(
      await generateGeminiText({
        contents,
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
