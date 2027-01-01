import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { searchNaver } from '@/infrastructure/places/placeValidator'

describe('searchNaver (NAVER API HUB)', () => {
  const originalFetch = globalThis.fetch
  const originalClientId = process.env.NAVER_CLIENT_ID
  const originalClientSecret = process.env.NAVER_CLIENT_SECRET

  beforeEach(() => {
    process.env.NAVER_CLIENT_ID = 'hub-client-id'
    process.env.NAVER_CLIENT_SECRET = 'hub-client-secret'
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
    if (originalClientId === undefined) delete process.env.NAVER_CLIENT_ID
    else process.env.NAVER_CLIENT_ID = originalClientId
    if (originalClientSecret === undefined) delete process.env.NAVER_CLIENT_SECRET
    else process.env.NAVER_CLIENT_SECRET = originalClientSecret
    vi.restoreAllMocks()
  })

  it('calls NAVER API HUB local search endpoint with NCP headers and parses items', async () => {
    const fetchMock = vi.fn(async () => {
      return new Response(
        JSON.stringify({
          items: [
            {
              title: '<b>어니언</b> 성수',
              address: '서울 성동구 성수동2가',
              roadAddress: '서울 성동구 아차산로9길 8',
              category: '카페',
              link: 'https://map.naver.com/p/entry/1234',
              telephone: '02-1234-5678',
            },
            {
              title: 'Unsafe Link Place',
              link: 'javascript:alert(1)',
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    })
    globalThis.fetch = fetchMock

    const outcome = await searchNaver('어니언', '성수동')

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [calledUrl, calledInit] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    const parsedUrl = new URL(calledUrl)
    expect(parsedUrl.origin).toBe('https://naverapihub.apigw.ntruss.com')
    expect(parsedUrl.pathname).toBe('/search/v1/local')
    expect(parsedUrl.searchParams.get('query')).toBe('어니언 성수동')
    expect(parsedUrl.searchParams.get('display')).toBe('3')
    expect(parsedUrl.searchParams.get('sort')).toBe('comment')
    expect(parsedUrl.searchParams.get('format')).toBe('json')

    const headers = calledInit.headers as Record<string, string>
    expect(headers['X-NCP-APIGW-API-KEY-ID']).toBe('hub-client-id')
    expect(headers['X-NCP-APIGW-API-KEY']).toBe('hub-client-secret')
    expect(headers['X-Naver-Client-Id']).toBeUndefined()
    expect(headers['X-Naver-Client-Secret']).toBeUndefined()

    expect(outcome).toEqual({
      quotaExceeded: false,
      failed: false,
      results: [
        {
          name: '어니언 성수',
          address: '서울 성동구 성수동2가',
          roadAddress: '서울 성동구 아차산로9길 8',
          category: '카페',
          mapUrl: 'https://map.naver.com/p/entry/1234',
          phone: '02-1234-5678',
          source: 'naver',
          verified: true,
        },
        {
          name: 'Unsafe Link Place',
          address: '',
          roadAddress: '',
          category: '',
          mapUrl: undefined,
          phone: '',
          source: 'naver',
          verified: true,
        },
      ],
    })
  })

  it('skips network call when credentials are missing', async () => {
    delete process.env.NAVER_CLIENT_ID
    delete process.env.NAVER_CLIENT_SECRET
    const fetchMock = vi.fn()
    globalThis.fetch = fetchMock

    const outcome = await searchNaver('어니언')
    expect(fetchMock).not.toHaveBeenCalled()
    expect(outcome).toEqual({ results: [], quotaExceeded: false, failed: false })
  })

  it('reports quotaExceeded on 429 and failed on non-ok or network errors', async () => {
    globalThis.fetch = vi.fn(async () => new Response('', { status: 429 }))
    expect(await searchNaver('어니언')).toEqual({
      results: [],
      quotaExceeded: true,
      failed: true,
    })

    globalThis.fetch = vi.fn(async () => new Response('', { status: 401 }))
    expect(await searchNaver('어니언')).toEqual({
      results: [],
      quotaExceeded: false,
      failed: true,
    })

    globalThis.fetch = vi.fn(async () => {
      throw new Error('network down')
    })
    expect(await searchNaver('어니언')).toEqual({
      results: [],
      quotaExceeded: false,
      failed: true,
    })
  })
})
