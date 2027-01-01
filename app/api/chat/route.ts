import { NextResponse } from 'next/server'
import { checkRateLimit, requireAuthenticatedUser } from '@/infrastructure/api/authGuard'
import { GeminiClientError, generateGeminiText } from '@/infrastructure/ai/geminiClient'

const MAX_MESSAGE_LENGTH = 1000
const GEMINI_TIMEOUT_MS = 15_000
const RATE_LIMIT = { limit: 20, windowMs: 60_000 }

export async function POST(req: Request) {
  const auth = await requireAuthenticatedUser(req)
  if (auth.errorResponse) return auth.errorResponse

  const rate = checkRateLimit(`chat:${auth.user.id}`, RATE_LIMIT)
  if (!rate.allowed) return rate.errorResponse

  let message = ''
  try {
    const raw: unknown = await req.json()
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return NextResponse.json({ error: '잘못된 요청 본문입니다.' }, { status: 400 })
    }
    const rawMessage = (raw as { message?: unknown }).message
    if (typeof rawMessage !== 'string' || !rawMessage.trim()) {
      return NextResponse.json({ error: '메시지를 입력해 주세요.' }, { status: 400 })
    }
    message = rawMessage.trim()
    if (message.length > MAX_MESSAGE_LENGTH) {
      return NextResponse.json(
        { error: `메시지는 최대 ${MAX_MESSAGE_LENGTH}자까지 입력할 수 있습니다.` },
        { status: 400 }
      )
    }
  } catch {
    return NextResponse.json({ error: 'JSON 본문을 해석할 수 없습니다.' }, { status: 400 })
  }

  try {
    const systemPrompt = [
      '당신은 커플 전용 앱 "우리사이"의 AI입니다. 자신을 비서라고 부르지 마세요.',
      '친절하고, 따뜻하며, 위트 있는 말투를 사용하세요.',
      '커플의 일정을 관리하고 데이트 코스를 제안하는 것이 주 역할입니다.',
      '답변은 짧고 명확하게(3문장 이내) 하세요.',
    ].join('\n')

    const responseText = await generateGeminiText({
      contents: message,
      systemInstruction: systemPrompt,
      timeoutMs: GEMINI_TIMEOUT_MS,
    })

    return NextResponse.json({ data: responseText })
  } catch (error: unknown) {
    if (error instanceof GeminiClientError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode })
    }
    console.error('[Chat API] Unexpected error:', error)
    return NextResponse.json({ error: 'AI 답변 생성 중 오류가 발생했습니다.' }, { status: 502 })
  }
}
