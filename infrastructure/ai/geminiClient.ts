import { ApiError, GoogleGenAI } from '@google/genai'

export const DEFAULT_GEMINI_MODEL = 'gemini-3.8-flash'

export class GeminiClientError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number
  ) {
    super(message)
    this.name = 'GeminiClientError'
  }
}

export function getGeminiModelName(): string {
  const configured = process.env.GEMINI_MODEL?.trim()
  return configured || DEFAULT_GEMINI_MODEL
}

function getValidatedApiKey(): string {
  const apiKey = process.env.GEMINI_API_KEY?.trim()
  if (!apiKey || apiKey === 'your-gemini-api-key' || apiKey.includes('your_')) {
    throw new GeminiClientError('Gemini API 키가 설정되지 않았습니다.', 503)
  }
  return apiKey
}

export interface GenerateGeminiTextOptions {
  contents: string | string[]
  systemInstruction?: string
  jsonMode?: boolean
  timeoutMs: number
}

export async function generateGeminiText(
  options: GenerateGeminiTextOptions
): Promise<string> {
  const apiKey = getValidatedApiKey()
  const model = getGeminiModelName()
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), options.timeoutMs)

  try {
    const ai = new GoogleGenAI({ apiKey })
    const response = await ai.models.generateContent({
      model,
      contents: options.contents,
      config: {
        abortSignal: controller.signal,
        ...(options.systemInstruction ? { systemInstruction: options.systemInstruction } : {}),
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

    return response.text ?? ''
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
