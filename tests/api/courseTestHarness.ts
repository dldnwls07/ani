import { vi } from 'vitest'
import { createGeminiClient } from '@/infrastructure/ai/geminiClient'
import { createPlannerModel } from '@/infrastructure/ai/plannerModel'
import type { CourseDeps } from '@/infrastructure/api/handlers/datePlanner'
import { createRateLimiter } from '@/infrastructure/api/rateLimiter'

export const SEOUL = '서울특별시 성동구 성수동'
export const TARGET_DATE = '2026-12-27'
export const PLACES = { '어니언 성수': SEOUL, 서울숲: SEOUL, 대림창고: SEOUL, 할아버지공장: SEOUL }

export interface ServiceOptions {
  /** One per model call, in order. The last one repeats. A number is an HTTP error. */
  proposals?: unknown[]
  /** Real places by name. Anything else gets an unrelated search result. */
  places?: Record<string, string>
  placeStatus?: number
  /** Optional barrier awaited before returning a model response, for concurrency tests. */
  onModelCall?: () => Promise<void>
}

export const option = (place: string, rest: object = {}) => ({
  place,
  recommendation: '걸어서 갈 수 있어요.',
  category: 'CAFE',
  ...rest,
})

export const item = (time: string, endTime: string, place: string, rest: object = {}) => ({
  time,
  endTime,
  options: [option(place, rest)],
})

export const course = (...items: unknown[]) => ({
  area: '서울 성수동',
  title: '성수 산책',
  description: '성수동을 천천히 걸어요.',
  reason: '가까운 곳끼리 묶었어요.',
  items,
})

export function createCourseTestContext() {
  const getRecommendationLeft = vi.fn<(token: string) => Promise<number>>()
  const takeRecommendation = vi.fn<(token: string) => Promise<{ day: string; left: number }>>()
  const getSwapLeft = vi.fn<(token: string, id: object) => Promise<number>>()
  const takeSwap = vi.fn<(token: string, id: object) => Promise<number>>()
  const verifyToken = vi.fn<CourseDeps['verifyToken']>()

  const prompts: string[] = []
  const modelUrls: string[] = []
  const searches: string[] = []

  const stubServices = ({
    proposals = [course(item('12:00', '13:00', '어니언 성수'), item('13:30', '15:00', '서울숲'))],
    places = { '어니언 성수': SEOUL, 서울숲: SEOUL },
    placeStatus = 200,
    onModelCall,
  }: ServiceOptions = {}) => {
    vi.stubGlobal('fetch', async (input: unknown, init?: RequestInit) => {
      const url = String(input)
      if (url.includes('generativelanguage')) {
        const proposal = proposals[Math.min(prompts.length, proposals.length - 1)]
        modelUrls.push(url)
        prompts.push(JSON.parse(String(init?.body)).contents[0].parts[0].text)
        if (onModelCall) await onModelCall()
        if (typeof proposal === 'number') {
          return Response.json(
            { error: { code: proposal, message: 'upstream detail' } },
            { status: proposal }
          )
        }
        const isCourse = typeof proposal === 'object' && proposal !== null && 'items' in proposal
        const text =
          typeof proposal === 'string'
            ? proposal
            : JSON.stringify(isCourse ? { courses: [proposal] } : proposal)
        return Response.json({ candidates: [{ content: { role: 'model', parts: [{ text }] } }] })
      }
      if (placeStatus !== 200) return new Response('{}', { status: placeStatus })
      if (url.includes('kakao')) return Response.json({ documents: [] })
      if (url.includes('naver')) {
        const query = new URL(url).searchParams.get('query') ?? ''
        searches.push(query)
        const name = Object.keys(places).find((place) => query.includes(place))
        return Response.json({
          items: [
            name
              ? {
                  title: `<b>${name}</b>`,
                  address: places[name],
                  roadAddress: places[name],
                  category: '카페',
                  mapx: '1270500000',
                  mapy: '375400000',
                }
              : { title: '전혀다른국밥', address: SEOUL, roadAddress: SEOUL, category: '음식점' },
          ],
        })
      }
      throw new Error(`Unexpected fetch: ${url}`)
    })
  }

  getRecommendationLeft.mockResolvedValue(3)
  takeRecommendation.mockResolvedValue({ day: '2026-12-20', left: 2 })
  getSwapLeft.mockResolvedValue(3)
  takeSwap.mockResolvedValue(2)
  verifyToken.mockImplementation(async (token) => {
    if (token === 'valid-token') return { id: 'user-1' }
    if (token === 'other-token') return { id: 'user-2' }
    return null
  })

  const deps: CourseDeps = {
    verifyToken,
    rateLimiter: createRateLimiter(),
    quota: { getRecommendationLeft, takeRecommendation, getSwapLeft, takeSwap },
    model: createPlannerModel(createGeminiClient()),
  }

  vi.stubEnv('GEMINI_API_KEY', 'test-gemini-key')
  vi.stubEnv('GEMINI_MODEL', '')
  vi.stubEnv('NAVER_CLIENT_ID', 'test-naver-id')
  vi.stubEnv('NAVER_CLIENT_SECRET', 'test-naver-secret')
  vi.stubEnv('KAKAO_REST_API_KEY', 'test-kakao-key')
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  stubServices()

  return {
    deps,
    prompts,
    modelUrls,
    searches,
    stubServices,
    verifyToken,
    getRecommendationLeft,
    takeRecommendation,
    getSwapLeft,
    takeSwap,
  }
}
