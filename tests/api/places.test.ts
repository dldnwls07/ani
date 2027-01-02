import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Place } from '@/domain/course/entities/DateCourse'
import type { GuardDeps } from '@/infrastructure/api/createHandler'
import { createLocatePlacesHandler as LOCATE } from '@/infrastructure/api/handlers/locatePlaces'
import { createNearbyPlacesHandler as NEARBY } from '@/infrastructure/api/handlers/nearbyPlaces'
import { createSearchPlacesHandler as SEARCH } from '@/infrastructure/api/handlers/searchPlaces'
import { createRateLimiter } from '@/infrastructure/api/rateLimiter'

const SEOUL = '서울특별시 성동구 성수동'
let deps: GuardDeps
const call = (createHandler: typeof LOCATE, body: object, token = 'valid-token') =>
  createHandler(deps)(
    new Request('http://localhost/api/places', {
      method: 'POST',
      headers: { authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    })
  )
const read = async (res: Response) => ((await res.json()) as { data: (Place | null)[] }).data

describe('places from the map services', () => {
  let searches: string[]

  function stubMaps(kakao: object[], status = 200) {
    searches = []
    vi.stubGlobal('fetch', async (input: unknown) => {
      const url = new URL(String(input))
      searches.push(url.searchParams.get('query') ?? '')
      if (status !== 200) return new Response('{}', { status })
      return Response.json(url.hostname.includes('kakao') ? { documents: kakao } : { items: [] })
    })
  }
  const doc = (name: string, address = SEOUL, category = '음식점 > 한식', y = '37.54') => ({
    category_name: category,
    place_name: name,
    address_name: address,
    road_address_name: address,
    place_url: 'https://place.map.kakao.com/1',
    x: '127.05',
    y,
  })

  beforeEach(() => {
    deps = {
      verifyToken: async (token) => (token === 'valid-token' ? { id: 'user-1' } : null),
      rateLimiter: createRateLimiter(),
    }
    for (const key of ['NAVER_CLIENT_ID', 'NAVER_CLIENT_SECRET', 'KAKAO_REST_API_KEY']) {
      vi.stubEnv(key, 'test-key')
    }
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  it('lists places of the area for the food they chose', async () => {
    stubMaps([doc('성수국밥'), doc('부산밀면', '부산 해운대구 우동')])
    const places = await read(
      await call(NEARBY, { area: '성수동', kind: 'RESTAURANT', foods: ['KOREAN', 'DESSERT'] })
    )
    expect(places).toEqual([expect.objectContaining({ name: '성수국밥', lat: 37.54, lng: 127.05 })])
    expect(searches.every((query) => query.includes('한식'))).toBe(true)
  })

  it('keeps restaurants and cafes out of the sights', async () => {
    stubMaps([
      doc('공원옆고깃집'),
      doc('공원카페', SEOUL, '음식점 > 카페'),
      doc('자동차전시장', SEOUL, '교통,수송 > 자동차 > 전시장'),
      doc('서울숲', SEOUL, '여행 > 공원 > 도시근린공원'),
    ])
    const names = async (kind: string) =>
      (await read(await call(NEARBY, { area: '성수동', kind, foods: [] }))).map((p) => p?.name)
    expect(await names('SIGHT')).toEqual(['서울숲'])
    expect(await names('CAFE')).toEqual(['공원카페'])
    expect(await names('RESTAURANT')).toEqual(['공원옆고깃집'])
  })

  it('says so when the map services are down, and when there is simply nothing', async () => {
    stubMaps([], 500)
    expect((await call(NEARBY, { area: '성수동', kind: 'CAFE', foods: [] })).status).toBe(503)
    stubMaps([])
    expect(await read(await call(NEARBY, { area: '성수동', kind: 'CAFE', foods: [] }))).toEqual([])
    for (const key of ['NAVER_CLIENT_ID', 'KAKAO_REST_API_KEY']) vi.stubEnv(key, '')
    expect((await call(NEARBY, { area: '성수동', kind: 'CAFE', foods: [] })).status).toBe(503)
  })

  it('locates saved names in order and leaves gaps for unknown ones', async () => {
    stubMaps([doc('서울숲')])
    expect(await read(await call(LOCATE, { names: ['우리집', '서울숲'] }))).toEqual([
      null,
      expect.objectContaining({ name: '서울숲', lat: 37.54 }),
    ])
  })

  it('takes the branch near the day, across provinces too, and does not blame places for a failure', async () => {
    stubMaps([
      doc('공차', '부산 해운대구 우동', '음식점 > 카페', '35.16'),
      doc('공차', '경기 파주시 탄현면', '음식점 > 카페', '37.75'),
      doc('서울숲'),
    ])
    expect(await read(await call(LOCATE, { names: ['공차', '서울숲'] }))).toEqual([
      expect.objectContaining({ address: '경기 파주시 탄현면' }),
      expect.objectContaining({ name: '서울숲' }),
    ])
    stubMaps([], 500)
    expect((await call(LOCATE, { names: ['공차', '서울숲'] })).status).toBe(503)
  })

  it.each([
    [NEARBY, { area: '', kind: 'CAFE', foods: [] }],
    [NEARBY, { area: '성수동', kind: 'HOTEL', foods: [] }],
    [NEARBY, { area: '성수동', kind: 'CAFE', foods: ['IGNORE'] }],
    [LOCATE, { names: [] }],
    [LOCATE, { names: [''] }],
    [LOCATE, { names: Array.from({ length: 11 }, () => '서울숲') }],
    [LOCATE, { names: 'hello' }],
    [SEARCH, { query: '' }],
    [SEARCH, { query: '   ' }],
    [SEARCH, { query: 123 }],
    [SEARCH, { query: '가'.repeat(101) }],
  ])('rejects bad input', async (handler, body) => {
    stubMaps([])
    expect((await call(handler, body)).status).toBe(400)
    expect(searches).toEqual([])
  })

  it('needs a login', async () => {
    stubMaps([])
    expect((await call(NEARBY, {}, 'bad')).status).toBe(401)
    expect((await call(LOCATE, {}, 'bad')).status).toBe(401)
    expect((await call(SEARCH, {}, 'bad')).status).toBe(401)
  })

  it('searches both services, keeps Kakao links on duplicates, skips nameless items, and caps at 15', async () => {
    const kakaoDocs = [
      doc('서울숲', SEOUL, '여행 > 공원'),
      ...Array.from({ length: 14 }, (_, i) => doc(`카페${i}`)),
    ]
    const naverItems = [
      { title: '<b>서울 숲</b>', address: SEOUL, roadAddress: SEOUL },
      { title: '   ', address: SEOUL },
      { title: '대림창고', address: SEOUL, roadAddress: SEOUL },
      { title: '성수연방', address: SEOUL, roadAddress: SEOUL },
    ]
    vi.stubGlobal('fetch', async (input: unknown) => {
      const isKakao = new URL(String(input)).hostname.includes('kakao')
      return Response.json(isKakao ? { documents: kakaoDocs } : { items: naverItems })
    })
    const places = await read(await call(SEARCH, { query: ' 성수 ' }))
    expect(places).toHaveLength(15)
    expect(places[0]).toMatchObject({
      name: '서울숲',
      source: 'kakao',
      mapUrl: 'https://place.map.kakao.com/1',
    })
    expect(places.find((p) => p?.name === '서울 숲')).toBeUndefined()

    vi.stubGlobal('fetch', async (input: unknown) => {
      const isKakao = new URL(String(input)).hostname.includes('kakao')
      return Response.json(isKakao ? { documents: [] } : { items: naverItems })
    })
    const naverOnly = await read(await call(SEARCH, { query: '성수' }))
    expect(naverOnly.map((p) => p?.name)).toEqual(['서울 숲', '대림창고', '성수연방'])
  })

  it('uses the working service, reports 503 when none can answer, and returns empty when nothing matches', async () => {
    vi.stubGlobal('fetch', async (input: unknown) => {
      const isKakao = new URL(String(input)).hostname.includes('kakao')
      if (isKakao) return new Response('{}', { status: 429 })
      return Response.json({ items: [{ title: '대림창고', address: SEOUL }] })
    })
    expect((await read(await call(SEARCH, { query: '대림' }))).map((p) => p?.name)).toEqual(['대림창고'])

    stubMaps([], 500)
    expect((await call(SEARCH, { query: '대림' })).status).toBe(503)

    stubMaps([])
    expect(await read(await call(SEARCH, { query: '대림' }))).toEqual([])

    for (const key of ['NAVER_CLIENT_ID', 'KAKAO_REST_API_KEY']) vi.stubEnv(key, '')
    expect((await call(SEARCH, { query: '대림' })).status).toBe(503)
  })

  it('rate-limits place searches per user', async () => {
    stubMaps([doc('서울숲')])
    const handler = SEARCH(deps)
    const send = () =>
      handler(
        new Request('http://localhost/api/places/search', {
          method: 'POST',
          headers: { authorization: 'Bearer valid-token' },
          body: JSON.stringify({ query: '서울숲' }),
        })
      )
    for (let i = 0; i < 30; i += 1) expect((await send()).status).toBe(200)
    const blocked = await send()
    expect(blocked.status).toBe(429)
    expect(blocked.headers.get('Retry-After')).toBeTruthy()
  })

  it('orders nearby place duplicates by preferredMap and rejects invalid preferredMap', async () => {
    vi.stubGlobal('fetch', async (input: unknown) => {
      const isKakao = new URL(String(input)).hostname.includes('kakao')
      return Response.json(
        isKakao
          ? { documents: [doc('성수카페', SEOUL, '음식점 > 카페')] }
          : { items: [{ title: '성수카페', address: SEOUL, roadAddress: SEOUL, category: '카페' }] }
      )
    })
    const kakao = await read(
      await call(NEARBY, { area: '성수동', kind: 'CAFE', foods: [], preferredMap: 'KAKAO' })
    )
    expect(kakao[0]?.source).toBe('kakao')

    const naver = await read(
      await call(NEARBY, { area: '성수동', kind: 'CAFE', foods: [], preferredMap: 'NAVER' })
    )
    expect(naver[0]?.source).toBe('naver')

    expect(
      (await call(NEARBY, { area: '성수동', kind: 'CAFE', foods: [], preferredMap: 'GOOGLE' })).status
    ).toBe(400)
  })
})
