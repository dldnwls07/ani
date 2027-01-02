import { COURSE_PERSONA } from '@/infrastructure/ai/coursePrompt'
import { GeminiClient, GeminiClientError } from '@/infrastructure/ai/geminiClient'
import { PlannerError } from '@/infrastructure/ai/plannerError'
import { isPlaceSearchConfigured } from '@/infrastructure/places/placeSearch'

const PER_CALL_TIMEOUT_MS = 30000
const MAX_OPTIONS = 3
const VALID_CATEGORIES = new Set(['RESTAURANT', 'CAFE', 'WALK', 'EXHIBITION', 'ETC'])

/** The model as the planner sees it: a prompt goes in, an object comes out. */
export interface PlannerModel {
  /** Fails before anything is counted or paid for when there is no model to ask. */
  assertConfigured(): void
  /** Null when the reply is not JSON. */
  ask(contents: string, deadlineMs: number): Promise<Record<string, unknown> | null>
}

/** A place the model suggests. Nothing is known about it yet. */
export interface PlaceOption {
  place: string
  recommendation: string
  category: string
}

function parseObject(json: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(json)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null
  } catch {
    return null
  }
}

/** Models wrap their JSON in code fences or sentences now and then. */
function extractJson(reply: string): Record<string, unknown> | null {
  const body = /```(?:json)?\s*([\s\S]*?)```/.exec(reply)?.[1] ?? reply
  return parseObject(body) ?? parseObject(body.slice(body.indexOf('{'), body.lastIndexOf('}') + 1))
}

const NO_EMOJI_RULE = '이모지, 이모티콘, 장식용 기호(하트, 별 등)는 절대 쓰지 마세요.'
const EMOJI =
  /[ \t]*(?:(?![©®™])[\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator}\u200D\uFE0F\u20E3])+/gu

/** A text the model wrote, without the emoji it adds even when told not to. */
export function text(value: unknown): string {
  return typeof value === 'string' ? value.replace(EMOJI, '').trim() : ''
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
export function assertPlannerConfigured(model: PlannerModel): void {
  if (!isPlaceSearchConfigured()) {
    throw new PlannerError(
      '장소 검증 API 키(NAVER 또는 KAKAO)가 설정되지 않아 추천을 진행할 수 없습니다.',
      503
    )
  }
  model.assertConfigured()
}

export function getRemainingMs(deadlineMs: number): number {
  const remaining = deadlineMs - Date.now()
  if (remaining <= 0) {
    throw new PlannerError('추천 생성 시간이 초과되었습니다.', 504)
  }
  return remaining
}

export function createPlannerModel(gemini: GeminiClient): PlannerModel {
  const explain = (err: unknown) =>
    err instanceof GeminiClientError ? new PlannerError(err.message, err.statusCode) : err

  return {
    assertConfigured() {
      try {
        gemini.assertConfigured()
      } catch (err: unknown) {
        throw explain(err)
      }
    },
    async ask(contents, deadlineMs) {
      const timeoutMs = Math.min(PER_CALL_TIMEOUT_MS, getRemainingMs(deadlineMs))
      try {
        return extractJson(
          await gemini.generateJson({
            contents,
            systemInstruction: `${COURSE_PERSONA}\n${NO_EMOJI_RULE}`,
            timeoutMs,
          })
        )
      } catch (err: unknown) {
        throw explain(err)
      }
    },
  }
}
