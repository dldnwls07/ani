import { ApiError, GoogleGenAI, ThinkingLevel } from '@google/genai'
import { withTimeout } from '@/infrastructure/http/withTimeout'

export const DEFAULT_GEMINI_MODEL = 'gemini-3.8-flash'
export const FALLBACK_GEMINI_MODEL = 'gemini-3.5-flash-lite'

/** Share of a call's time budget the primary model may use before the fallback takes over. */
const PRIMARY_TIMEOUT_SHARE = 0.7
const PRIMARY_COOLDOWN_MS = 5 * 60_000

export class GeminiClientError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number
  ) {
    super(message)
    this.name = 'GeminiClientError'
  }
}

export interface GenerateJsonOptions {
  readonly contents: string
  readonly systemInstruction?: string
  readonly timeoutMs: number
}

export interface GeminiClient {
  /** Throws when there is no usable key, so callers can stop before doing any work. */
  assertConfigured(): void
  /**
   * The raw reply, which should be JSON. When the configured model is down, out of quota or too
   * slow, the same call continues on the fallback model within the original time budget.
   */
  generateJson(options: GenerateJsonOptions): Promise<string>
}

function getValidatedApiKey(): string {
  const apiKey = process.env.GEMINI_API_KEY?.trim()
  if (!apiKey || apiKey === 'your-gemini-api-key' || apiKey.includes('your_')) {
    throw new GeminiClientError('Gemini API 키가 설정되지 않았어요.', 503)
  }
  return apiKey
}

async function callModel(
  ai: GoogleGenAI,
  model: string,
  { contents, systemInstruction }: GenerateJsonOptions,
  timeoutMs: number
): Promise<string> {
  return withTimeout(timeoutMs, async (signal) => {
    try {
      const response = await ai.models.generateContent({
        model,
        contents,
        config: {
          abortSignal: signal,
          systemInstruction,
          responseMimeType: 'application/json',
          temperature: 0.7,
          topP: 0.8,
          topK: 40,
          // By default this model thinks for 25 to 55 seconds over a course, past any limit here.
          // Other models may not know the setting.
          ...(model === DEFAULT_GEMINI_MODEL && {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          }),
        },
      })
      return response.text ?? ''
    } catch (err: unknown) {
      if (signal.aborted) throw new GeminiClientError('AI 응답이 너무 오래 걸려요. 다시 시도해 주세요.', 504)
      console.error('[GeminiClient] API call failed:', err)
      if (err instanceof ApiError && (err.status === 429 || err.status >= 500)) {
        throw new GeminiClientError(
          'AI 서비스가 지금 요청을 처리할 수 없어요. 잠시 후 다시 시도해 주세요.',
          503
        )
      }
      throw new GeminiClientError('AI 응답 생성 중 문제가 생겼어요.', 502)
    }
  })
}

/** Each client remembers an outage for itself, so every server instance discovers it on its own. */
export function createGeminiClient(): GeminiClient {
  let primaryUnavailableUntil = 0

  return {
    assertConfigured: () => void getValidatedApiKey(),

    async generateJson(options) {
      const ai = new GoogleGenAI({ apiKey: getValidatedApiKey() })
      const primary = process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL
      if (primary === FALLBACK_GEMINI_MODEL || Date.now() < primaryUnavailableUntil) {
        return callModel(ai, FALLBACK_GEMINI_MODEL, options, options.timeoutMs)
      }

      const startedAt = Date.now()
      try {
        return await callModel(ai, primary, options, options.timeoutMs * PRIMARY_TIMEOUT_SHARE)
      } catch (err: unknown) {
        const isUnavailable =
          err instanceof GeminiClientError && (err.statusCode === 503 || err.statusCode === 504)
        if (!isUnavailable) throw err

        primaryUnavailableUntil = Date.now() + PRIMARY_COOLDOWN_MS
        const remainingMs = options.timeoutMs - (Date.now() - startedAt)
        if (remainingMs <= 0) throw err
        console.warn(`[GeminiClient] ${primary} unavailable (${err.statusCode}), falling back to ${FALLBACK_GEMINI_MODEL}`)
        return callModel(ai, FALLBACK_GEMINI_MODEL, options, remainingMs)
      }
    },
  }
}
