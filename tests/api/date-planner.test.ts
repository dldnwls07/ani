import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { POST as datePlannerPOST } from '@/app/api/date-planner/route'
import { POST as chatPOST } from '@/app/api/chat/route'
import {
  resetRateLimiterForTesting,
  setTokenVerifierForTesting,
} from '@/infrastructure/api/authGuard'
import { resetGeminiFallbackForTesting } from '@/infrastructure/ai/geminiClient'
import { isNameMatch } from '@/infrastructure/places/placeValidator'

const originalFetch = globalThis.fetch
const originalEnv = { ...process.env }

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

function geminiTextResponse(payload: unknown): Response {
  return jsonResponse({
    candidates: [
      {
        content: {
          parts: [{ text: typeof payload === 'string' ? payload : JSON.stringify(payload) }],
          role: 'model',
        },
        finishReason: 'STOP',
        index: 0,
      },
    ],
  })
}

function authedRequest(url: string, body: unknown, token = 'valid-token'): Request {
  return new Request(url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  })
}

describe('Date Planner & AI API protection and honest failure handling', () => {
  beforeEach(() => {
    resetGeminiFallbackForTesting()
    resetRateLimiterForTesting()
    setTokenVerifierForTesting(async (token) =>
      token === 'valid-token' ? { id: 'user-1', email: 'alice@example.com' } : null
    )
    process.env.GEMINI_API_KEY = 'test-gemini-key'
    delete process.env.GEMINI_MODEL
    process.env.NAVER_CLIENT_ID = 'test-naver-id'
    process.env.NAVER_CLIENT_SECRET = 'test-naver-secret'
    process.env.KAKAO_REST_API_KEY = 'test-kakao-key'
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
    setTokenVerifierForTesting(null)
    resetRateLimiterForTesting()
    for (const key of Object.keys(process.env)) {
      if (!(key in originalEnv)) delete process.env[key]
    }
    Object.assign(process.env, originalEnv)
    vi.restoreAllMocks()
  })

  it('rejects unauthenticated requests with 401 across date-planner and chat', async () => {
    const fetchSpy = vi.fn()
    globalThis.fetch = fetchSpy

    const plannerRes = await datePlannerPOST(
      new Request('http://localhost/api/date-planner', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ targetDate: '2026-12-27', schedules: [], wishlists: [] }),
      })
    )
    expect(plannerRes.status).toBe(401)

    const invalidTokenRes = await datePlannerPOST(
      authedRequest(
        'http://localhost/api/date-planner',
        { targetDate: '2026-12-27', schedules: [], wishlists: [] },
        'bad-token'
      )
    )
    expect(invalidTokenRes.status).toBe(401)

    const chatRes = await chatPOST(
      new Request('http://localhost/api/chat', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ message: '안녕' }),
      })
    )
    expect(chatRes.status).toBe(401)

    // Zero paid/external calls made for unauthenticated requests
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('enforces input length/format validation (400) and per-user rate limits (429)', async () => {
    const badDateRes = await datePlannerPOST(
      authedRequest('http://localhost/api/date-planner', {
        targetDate: 'not-a-date',
        schedules: [],
        wishlists: [],
      })
    )
    expect(badDateRes.status).toBe(400)

    const tooManySchedules = Array.from({ length: 51 }, (_, i) => ({ id: `s-${i}` }))
    const oversizedRes = await datePlannerPOST(
      authedRequest('http://localhost/api/date-planner', {
        targetDate: '2026-12-27',
        schedules: tooManySchedules,
        wishlists: [],
      })
    )
    expect(oversizedRes.status).toBe(400)

    const longChatRes = await chatPOST(
      authedRequest('http://localhost/api/chat', { message: 'a'.repeat(1001) })
    )
    expect(longChatRes.status).toBe(400)

    // Trigger rate limit (5 requests/min for date-planner)
    delete process.env.NAVER_CLIENT_ID
    delete process.env.NAVER_CLIENT_SECRET
    delete process.env.KAKAO_REST_API_KEY
    resetRateLimiterForTesting()

    for (let i = 0; i < 5; i++) {
      const res = await datePlannerPOST(
        authedRequest('http://localhost/api/date-planner', {
          targetDate: '2026-12-27',
          schedules: [],
          wishlists: [],
        })
      )
      expect(res.status).toBe(503)
    }

    const limitedRes = await datePlannerPOST(
      authedRequest('http://localhost/api/date-planner', {
        targetDate: '2026-12-27',
        schedules: [],
        wishlists: [],
      })
    )
    expect(limitedRes.status).toBe(429)
    expect(limitedRes.headers.get('retry-after')).toBeTruthy()
  })

  it('Repro 1 (nokeys): fails with 503 and 0 Gemini calls when no place API keys are configured', async () => {
    delete process.env.NAVER_CLIENT_ID
    delete process.env.NAVER_CLIENT_SECRET
    delete process.env.KAKAO_REST_API_KEY

    let geminiCalls = 0
    globalThis.fetch = vi.fn(async (url) => {
      if (String(url).includes('generativelanguage')) geminiCalls += 1
      throw new Error(`Unexpected fetch: ${String(url)}`)
    })

    const res = await datePlannerPOST(
      authedRequest('http://localhost/api/date-planner', {
        targetDate: '2026-12-27',
        schedules: [],
        wishlists: [],
        timezoneOffset: -540,
      })
    )

    expect(res.status).toBe(503)
    expect(geminiCalls).toBe(0)
  })

  it('Repro 2 (quota): fails honestly with 429 when place search providers hit quota limit', async () => {
    globalThis.fetch = vi.fn(async (url, init) => {
      const target = String(url)
      if (target.includes('generativelanguage')) {
        const body = JSON.parse(String(init?.body ?? '{}'))
        const prompt: string = body.contents?.[0]?.parts?.[0]?.text ?? ''
        if (prompt.includes('전략 Planner')) {
          return geminiTextResponse({ targetArea: '서울 성수동', availableTimeSlots: ['13:00~18:00'] })
        }
        return geminiTextResponse({
          title: '성수 데이트',
          description: '설명',
          reason: '이유',
          items: [{ time: '13:00', place: '어니언 성수', recommendation: '빵 추천', category: 'CAFE' }],
        })
      }
      if (target.includes('naver') || target.includes('kakao')) {
        return new Response('{}', { status: 429 })
      }
      throw new Error(`Blocked fetch: ${target}`)
    })

    const res = await datePlannerPOST(
      authedRequest('http://localhost/api/date-planner', {
        targetDate: '2026-12-27',
        schedules: [],
        wishlists: [],
        timezoneOffset: -540,
      })
    )

    expect(res.status).toBe(429)
    const json = (await res.json()) as { error?: string }
    expect(json.error).toContain('한도')
  })

  it('Repro 3 (mismatch): excludes unmatched places without substituting unrelated results and returns 422', async () => {
    globalThis.fetch = vi.fn(async (url, init) => {
      const target = String(url)
      if (target.includes('generativelanguage')) {
        const body = JSON.parse(String(init?.body ?? '{}'))
        const prompt: string = body.contents?.[0]?.parts?.[0]?.text ?? ''
        if (prompt.includes('전략 Planner')) {
          return geminiTextResponse({ targetArea: '서울 성수동', availableTimeSlots: ['13:00~18:00'] })
        }
        if (prompt.includes('데이트 코스 마스터')) {
          return geminiTextResponse({
            title: 'T',
            description: 'D',
            reason: 'R',
            items: [
              {
                time: '13:00',
                place: '없는카페ZZZ',
                recommendation: '창가 자리 추천',
                category: 'CAFE',
              },
            ],
          })
        }
        return geminiTextResponse({ pass: false, score: 10, critique: 'bad' })
      }
      if (target.includes('naver')) {
        return jsonResponse({
          items: [
            {
              title: '<b>전혀다른</b>국밥',
              address: '성수동',
              roadAddress: '성수로 1',
              category: '음식점',
            },
          ],
        })
      }
      if (target.includes('kakao')) {
        return jsonResponse({ documents: [] })
      }
      throw new Error(`Blocked fetch: ${target}`)
    })

    const res = await datePlannerPOST(
      authedRequest('http://localhost/api/date-planner', {
        targetDate: '2026-12-27',
        schedules: [],
        wishlists: [],
        timezoneOffset: -540,
      })
    )

    expect(res.status).toBe(422)
    const json = (await res.json()) as { error?: string; data?: unknown }
    expect(json.data).toBeUndefined()
    expect(json.error).toBeTruthy()
  })

  it('Repro 4 (critic): prevents final Critic step from mutating verified places, times, or addresses', async () => {
    globalThis.fetch = vi.fn(async (url, init) => {
      const target = String(url)
      if (target.includes('generativelanguage')) {
        const body = JSON.parse(String(init?.body ?? '{}'))
        const prompt: string = body.contents?.[0]?.parts?.[0]?.text ?? ''
        if (prompt.includes('전략 Planner')) {
          return geminiTextResponse({ targetArea: '서울 성수동', availableTimeSlots: ['13:00~18:00'] })
        }
        if (prompt.includes('데이트 코스 마스터')) {
          return geminiTextResponse({
            title: '성수동 감성 코스',
            description: '성수 나들이',
            reason: '분위기 좋은 카페',
            items: [
              {
                time: '13:00',
                place: '어니언 성수',
                recommendation: '빵과 커피',
                category: 'CAFE',
              },
            ],
          })
        }
        if (prompt.includes('검증 전문가')) {
          return geminiTextResponse({ pass: true, score: 92, critique: '' })
        }
        // Critic attempts to hallucinate a new place and alter time
        return geminiTextResponse({
          title: '둘만의 성수동 감성 코스',
          reason: '따뜻한 오후를 보내요',
          recommendations: ['햇살 좋은 창가에서 여유롭게 커피를 즐겨보세요'],
          items: [
            {
              time: '23:59',
              place: '비평가가 지어낸 곳',
              recommendation: '가짜 추천',
              category: 'RESTAURANT',
            },
          ],
        })
      }
      if (target.includes('naver')) {
        return jsonResponse({
          items: [
            {
              title: '<b>어니언</b> 성수',
              address: '서울 성동구 성수동2가',
              roadAddress: '서울 성동구 아차산로9길 8',
              category: '카페',
              link: 'https://map.naver.com/p/entry/1234',
            },
          ],
        })
      }
      if (target.includes('kakao')) {
        return jsonResponse({ documents: [] })
      }
      throw new Error(`Blocked fetch: ${target}`)
    })

    const res = await datePlannerPOST(
      authedRequest('http://localhost/api/date-planner', {
        targetDate: '2026-12-27',
        schedules: [],
        wishlists: [],
        timezoneOffset: -540,
      })
    )

    expect(res.status).toBe(200)
    const json = (await res.json()) as {
      data: {
        title: string
        items: Array<{
          time: string
          place: string
          recommendation: string
          address: string
          category: string
          verified: boolean
        }>
      }
      meta: { verified: boolean; score: number }
    }

    expect(json.meta.verified).toBe(true)
    expect(json.meta.score).toBe(92)
    expect(json.data.title).toBe('둘만의 성수동 감성 코스')
    expect(json.data.items).toHaveLength(1)
    expect(json.data.items[0].place).toBe('어니언 성수')
    expect(json.data.items[0].time).toBe('13:00')
    expect(json.data.items[0].address).toBe('서울 성동구 아차산로9길 8')
    expect(json.data.items[0].category).toBe('CAFE')
    expect(json.data.items[0].verified).toBe(true)
    expect(json.data.items[0].recommendation).toBe('햇살 좋은 창가에서 여유롭게 커피를 즐겨보세요')
  })

  it('rejects low-score Evaluator failure (422) even when a place matched', async () => {
    globalThis.fetch = vi.fn(async (url, init) => {
      const target = String(url)
      if (target.includes('generativelanguage')) {
        const body = JSON.parse(String(init?.body ?? '{}'))
        const prompt: string = body.contents?.[0]?.parts?.[0]?.text ?? ''
        if (prompt.includes('전략 Planner')) {
          return geminiTextResponse({ targetArea: '서울 성수동', availableTimeSlots: ['13:00~18:00'] })
        }
        if (prompt.includes('데이트 코스 마스터')) {
          return geminiTextResponse({
            title: '성수 코스',
            description: '설명',
            reason: '이유',
            items: [{ time: '13:00', place: '어니언 성수', recommendation: '추천', category: 'CAFE' }],
          })
        }
        return geminiTextResponse({ pass: false, score: 10, critique: '기존 일정과 충돌' })
      }
      if (target.includes('naver')) {
        return jsonResponse({
          items: [
            {
              title: '<b>어니언</b> 성수',
              address: '서울 성동구',
              roadAddress: '서울 성동구 아차산로9길 8',
              category: '카페',
            },
          ],
        })
      }
      if (target.includes('kakao')) {
        return jsonResponse({ documents: [] })
      }
      throw new Error(`Blocked fetch: ${target}`)
    })

    const res = await datePlannerPOST(
      authedRequest('http://localhost/api/date-planner', {
        targetDate: '2026-12-27',
        schedules: [],
        wishlists: [],
        timezoneOffset: -540,
      })
    )

    expect(res.status).toBe(422)
    const json = (await res.json()) as { error?: string; data?: unknown }
    expect(json.data).toBeUndefined()
    expect(json.error).toContain('품질 기준')
  })

  it('rejects 1-char false positives in isNameMatch and sanitizes upstream error details', async () => {
    expect(isNameMatch('없는카페ZZZ', '카')).toBe(false)
    expect(isNameMatch('없는카페ZZZ', '카페')).toBe(false)
    expect(isNameMatch('어니언 성수', '어니언 성수점')).toBe(true)

    globalThis.fetch = vi.fn(async (url) => {
      if (String(url).includes('generativelanguage')) {
        throw new Error('Error fetching from https://generativelanguage.googleapis.com/secret-internal')
      }
      return jsonResponse({})
    })

    const res = await chatPOST(authedRequest('http://localhost/api/chat', { message: '안녕' }))
    expect(res.status).toBe(502)
    const body = (await res.json()) as { error?: string; details?: string }
    expect(body.details).toBeUndefined()
    expect(body.error).not.toContain('generativelanguage')
  })

  it('uses supported gemini-3.8-flash model by default via @google/genai and supports GEMINI_MODEL override', async () => {
    const requestedUrls: string[] = []
    globalThis.fetch = vi.fn(async (url) => {
      requestedUrls.push(String(url))
      return geminiTextResponse('안녕하세요!')
    })

    const defaultRes = await chatPOST(authedRequest('http://localhost/api/chat', { message: '안녕' }))
    expect(defaultRes.status).toBe(200)
    expect(requestedUrls[0]).toContain('gemini-3.8-flash')

    process.env.GEMINI_MODEL = 'gemini-3.5-flash-lite'
    const customRes = await chatPOST(authedRequest('http://localhost/api/chat', { message: '안녕' }))
    expect(customRes.status).toBe(200)
    expect(requestedUrls[1]).toContain('gemini-3.5-flash-lite')

    process.env.GEMINI_API_KEY = 'your-gemini-api-key'
    const placeholderRes = await chatPOST(authedRequest('http://localhost/api/chat', { message: '안녕' }))
    expect(placeholderRes.status).toBe(503)
  })

  it.each([429, 503])('reports a Gemini %i as temporarily unavailable on chat and date-planner', async (status) => {
    globalThis.fetch = vi.fn(async () => jsonResponse({ error: { code: status, message: 'upstream detail' } }, status))
    vi.spyOn(console, 'error').mockImplementation(() => {})

    const responses = await Promise.all([
      chatPOST(authedRequest('http://localhost/api/chat', { message: '안녕' })),
      datePlannerPOST(authedRequest('http://localhost/api/date-planner', { targetDate: '2026-12-27' })),
    ])
    for (const res of responses) {
      expect(res.status).toBe(503)
      const body = (await res.json()) as { error: string }
      expect(body.error).toContain('잠시 후 다시 시도')
      expect(body.error).not.toContain('upstream detail')
    }
  })

  it('aborts with 429 on quota failure even when Gemini emits a malformed item alongside a valid one', async () => {
    let generatorCalls = 0
    globalThis.fetch = vi.fn(async (url, init) => {
      const target = String(url)
      if (target.includes('generativelanguage')) {
        const body = JSON.parse(String(init?.body ?? '{}'))
        const prompt: string = body.contents?.[0]?.parts?.[0]?.text ?? ''
        if (prompt.includes('전략 Planner')) {
          return geminiTextResponse({ targetArea: '서울 성수동', availableTimeSlots: ['13:00~18:00'] })
        }
        generatorCalls += 1
        return geminiTextResponse({
          title: '성수 코스',
          description: '설명',
          reason: '이유',
          items: [
            { time: '99:99', place: '잘못된시간', recommendation: 'x', category: 'CAFE' },
            { time: '13:00', place: '어니언 성수', recommendation: '추천', category: 'CAFE' },
          ],
        })
      }
      if (target.includes('naver') || target.includes('kakao')) {
        return new Response('{}', { status: 429 })
      }
      throw new Error(`Blocked fetch: ${target}`)
    })

    const res = await datePlannerPOST(
      authedRequest('http://localhost/api/date-planner', {
        targetDate: '2026-12-27',
        schedules: [],
        wishlists: [],
        timezoneOffset: -540,
      })
    )
    expect(res.status).toBe(429)
    expect(generatorCalls).toBe(1)
  })
})
