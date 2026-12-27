import { GoogleGenerativeAI } from '@google/generative-ai'
import { NextResponse } from 'next/server'
import { checkRateLimit, requireAuthenticatedUser } from '@/infrastructure/api/authGuard'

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

  const apiKey = process.env.GEMINI_API_KEY?.trim()
  if (!apiKey || apiKey === 'your-gemini-api-key' || apiKey.includes('your_')) {
    return NextResponse.json(
      { error: 'Gemini API 키가 설정되지 않았습니다.' },
      { status: 503 }
    )
  }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS)

  try {
    const genAI = new GoogleGenerativeAI(apiKey)
    const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash' })

    const systemPrompt = [
      '당신은 커플 전용 앱의 AI 비서입니다.',
      '친절하고, 따뜻하며, 위트 있는 말투를 사용하세요.',
      '커플의 일정을 관리하고 데이트 코스를 제안하는 것이 주 역할입니다.',
      '답변은 짧고 명확하게(3문장 이내) 하세요.',
    ].join('\n')

    const result = await model.generateContent([systemPrompt, message], {
      signal: controller.signal,
    })
    const responseText = result.response.text()

    return NextResponse.json({ data: responseText })
  } catch (error: unknown) {
    if (controller.signal.aborted) {
      return NextResponse.json({ error: 'AI 응답 시간이 초과되었습니다.' }, { status: 504 })
    }
    console.error('[Chat API] Gemini error:', error)
    return NextResponse.json({ error: 'AI 답변 생성 중 오류가 발생했습니다.' }, { status: 502 })
  } finally {
    clearTimeout(timer)
  }
}
