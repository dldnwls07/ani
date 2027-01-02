import { ApiError, GoogleGenAI } from '@google/genai'

export const DEFAULT_GEMINI_MODEL = 'gemini-3.8-flash'
export const FALLBACK_GEMINI_MODEL = 'gemini-3.5-flash-lite'

const NO_EMOJI_RULE = '이모지, 이모티콘, 장식용 기호(하트, 별 등)는 절대 쓰지 마세요.'
const EMOJI =
  /[ \t]*(?:(?![©®™])[\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator}\u200D\uFE0F\u20E3])+/gu

/** Models add emoji even when told not to. */
export function stripEmoji(text: string): string {
  return text.replace(EMOJI, '').trim()
}

/** Share of a call's time budget the primary model may use before the fallback takes over. */
const PRIMARY_TIMEOUT_SHARE = 0.6
const PRIMARY_COOLDOWN_MS = 5 * 60_000

// ponytail: per-process state; each server instance discovers an outage on its own.
let primaryUnavailableUntil = 0

export function resetGeminiFallbackForTesting(): void {
  primaryUnavailableUntil = 0
}

export class GeminiClientError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number
  ) {
    super(message)
    this.name = 'GeminiClientError'
  }
}

/** Model the next call will try first: the fallback while the primary is cooling down. */
export function getGeminiModelName(): string {
  if (Date.now() < primaryUnavailableUntil) return FALLBACK_GEMINI_MODEL
  return process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL
}

function getValidatedApiKey(): string {
  const apiKey = process.env.GEMINI_API_KEY?.trim()
  if (!apiKey || apiKey === 'your-gemini-api-key' || apiKey.includes('your_')) {
    throw new GeminiClientError('Gemini API 키가 설정되지 않았습니다.', 503)
  }
  return apiKey
}

/** Throws when there is no usable key, so callers can stop before doing any work. */
export function assertGeminiConfigured(): void {
  getValidatedApiKey()
}

export interface GenerateGeminiTextOptions {
  contents: string | string[]
  systemInstruction?: string
  jsonMode?: boolean
  timeoutMs: number
}

/**
 * Generates text with the configured model. When it is overloaded, out of quota or too slow,
 * the same call continues on the fallback model within the original time budget.
 */
export async function generateGeminiText(
  options: GenerateGeminiTextOptions
): Promise<string> {
  const ai = new GoogleGenAI({ apiKey: getValidatedApiKey() })
  const model = getGeminiModelName()
  if (model === FALLBACK_GEMINI_MODEL) {
    return callModel(ai, model, options, options.timeoutMs)
  }

  const startedAt = Date.now()
  try {
    return await callModel(ai, model, options, options.timeoutMs * PRIMARY_TIMEOUT_SHARE)
  } catch (err: unknown) {
    const isUnavailable =
      err instanceof GeminiClientError && (err.statusCode === 503 || err.statusCode === 504)
    if (!isUnavailable) throw err

    primaryUnavailableUntil = Date.now() + PRIMARY_COOLDOWN_MS
    console.warn(`[GeminiClient] ${model} unavailable, falling back to ${FALLBACK_GEMINI_MODEL}`)
    const remainingMs = options.timeoutMs - (Date.now() - startedAt)
    return callModel(ai, FALLBACK_GEMINI_MODEL, options, remainingMs)
  }
}

async function callModel(
  ai: GoogleGenAI,
  model: string,
  options: GenerateGeminiTextOptions,
  timeoutMs: number
): Promise<string> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  try {
    const response = await ai.models.generateContent({
      model,
      contents: options.contents,
      config: {
        abortSignal: controller.signal,
        systemInstruction: [options.systemInstruction, NO_EMOJI_RULE].filter(Boolean).join('\n'),
        ...(options.jsonMode
          ? {
              responseMimeType: 'application/json',
              temperature: 0.7,
              topP: 0.8,
              topK: 40,
            }
          : {}),
      },
    })

    return stripEmoji(response.text ?? '')
  } catch (err: unknown) {
    if (controller.signal.aborted) {
      throw new GeminiClientError('AI 응답 시간이 초과되었습니다.', 504)
    }
    console.error('[GeminiClient] API call failed:', err)
    if (err instanceof ApiError && (err.status === 429 || err.status === 503)) {
      throw new GeminiClientError(
        'AI 서비스가 지금 요청을 처리할 수 없습니다. 잠시 후 다시 시도해 주세요.',
        503
      )
    }
    throw new GeminiClientError('AI 응답 생성 중 오류가 발생했습니다.', 502)
  } finally {
    clearTimeout(timer)
  }
}
