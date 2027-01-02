import { beforeEach, describe, expect, it, vi } from 'vitest'
import { keepOneArea } from '@/infrastructure/places/courseArea'
import { isNameMatch } from '@/infrastructure/places/placeName'
import { deduplicatePlaceResults, searchNaver } from '@/infrastructure/places/placeSearch'
import { findPlacesNamed } from '@/infrastructure/places/placeValidator'

describe('searchNaver (NAVER API HUB)', () => {
  beforeEach(() => {
    vi.stubEnv('NAVER_CLIENT_ID', 'hub-client-id')
    vi.stubEnv('NAVER_CLIENT_SECRET', 'hub-client-secret')
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  it('calls NAVER API HUB local search endpoint with NCP headers and links to Naver Map instead of the business website', async () => {
    const fetchMock = vi.fn(async () => {
      return new Response(
        JSON.stringify({
          items: [
            {
              title: '<b>어니언</b> 성수',
              address: '서울 성동구 성수동2가',
              roadAddress: '서울 성동구 아차산로9길 8',
              category: '카페',
              link: 'https://onionkr.com/',
              telephone: '02-1234-5678',
            },
            {
              title: '주소/없는 가게?',
              link: 'javascript:alert(1)',
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    })
    vi.stubGlobal('fetch', fetchMock)

    const outcome = await searchNaver('어니언', '성수동')

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [calledUrl, calledInit] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    const parsedUrl = new URL(calledUrl)
    expect(parsedUrl.origin).toBe('https://naverapihub.apigw.ntruss.com')
    expect(parsedUrl.pathname).toBe('/search/v1/local')
    expect(parsedUrl.searchParams.get('query')).toBe('어니언 성수동')
    expect(parsedUrl.searchParams.get('display')).toBe('5')
    expect(parsedUrl.searchParams.get('sort')).toBe('random')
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
          mapUrl: `https://map.naver.com/p/search/${encodeURIComponent('서울 성동구 어니언 성수')}`,
          source: 'naver',
        },
        {
          name: '주소/없는 가게?',
          address: '',
          roadAddress: '',
          category: '',
          mapUrl: `https://map.naver.com/p/search/${encodeURIComponent('주소/없는 가게?')}`,
          source: 'naver',
        },
      ],
    })
  })

  it('decodes HTML entities in titles so names match and display correctly', async () => {
    vi.stubGlobal('fetch', async () =>
      Response.json({ items: [{ title: '<b>H&amp;M</b> 명동' }, { title: 'A&amp;lt;B' }] })
    )

    const results = (await searchNaver('H&M'))?.results ?? []

    expect(results.map((place) => place.name)).toEqual(['H&M 명동', 'A&lt;B'])
    expect(results[0].mapUrl).toBe(`https://map.naver.com/p/search/${encodeURIComponent('H&M 명동')}`)
    expect(isNameMatch('H&M', results[0].name, '서울 중구 명동1가')).toBe(true)
  })

  it('skips network call when credentials are missing', async () => {
    vi.stubEnv('NAVER_CLIENT_ID', '')
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    const outcome = await searchNaver('어니언')
    expect(fetchMock).not.toHaveBeenCalled()
    expect(outcome).toBeNull()
  })

  it('reports quotaExceeded on 429 and failed on non-ok or network errors', async () => {
    vi.stubGlobal('fetch', async () => new Response('', { status: 429 }))
    expect(await searchNaver('어니언')).toEqual({
      results: [],
      quotaExceeded: true,
      failed: true,
    })

    vi.stubGlobal('fetch', async () => new Response('', { status: 401 }))
    expect(await searchNaver('어니언')).toEqual({
      results: [],
      quotaExceeded: false,
      failed: true,
    })

    vi.stubGlobal('fetch', async () => {
      throw new Error('network down')
    })
    expect(await searchNaver('어니언')).toEqual({
      results: [],
      quotaExceeded: false,
      failed: true,
    })
  })
})

describe('findPlacesNamed', () => {
  const SEOUL = '서울 성동구 성수동'

  /** A number is an HTTP error. Without an answer the service has no key. */
  function stubServices(answers: { naver?: object[] | number; kakao?: object[] | number }) {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.stubEnv('NAVER_CLIENT_ID', answers.naver === undefined ? '' : 'id')
    vi.stubEnv('NAVER_CLIENT_SECRET', 'secret')
    vi.stubEnv('KAKAO_REST_API_KEY', answers.kakao === undefined ? '' : 'key')
    vi.stubGlobal('fetch', async (url: unknown) => {
      const isKakao = String(url).includes('kakao')
      const answer = (isKakao ? answers.kakao : answers.naver) ?? []
      if (typeof answer === 'number') return new Response('', { status: answer })
      return Response.json(isKakao ? { documents: answer } : { items: answer })
    })
  }

  it('uses what one service found when the other is down, and logs the failure', async () => {
    stubServices({ naver: 500, kakao: [{ place_name: '서울숲', address_name: SEOUL, place_url: 'javascript:1' }] })
    const found = await findPlacesNamed('서울숲')
    expect(found).toMatchObject({
      matches: [{ name: '서울숲', source: 'kakao', mapUrl: undefined }],
      allProvidersFailed: false,
    })
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('naver'), 500)
  })

  it.each([
    ['one failed and the other has no key', { naver: 429 }, { allProvidersFailed: true, quotaExceeded: true }],
    ['both failed', { naver: 500, kakao: 401 }, { allProvidersFailed: true, quotaExceeded: false }],
    ['one is out of quota but the other answered', { naver: 429, kakao: [] }, { allProvidersFailed: false, quotaExceeded: false }],
    ['nobody could be asked', {}, { allProvidersFailed: true, quotaExceeded: false }],
  ])('tells a failure from an empty answer when %s', async (_name, answers, expected) => {
    stubServices(answers)
    expect(await findPlacesNamed('서울숲')).toEqual({ matches: [], ...expected })
  })

  it('puts the one in the asked area first', async () => {
    stubServices({
      naver: [{ title: '공차', address: '부산 해운대구 우동' }],
      kakao: [{ place_name: '공차', address_name: SEOUL }],
    })
    const { matches } = await findPlacesNamed('공차', '성수동')
    expect(matches.map(({ source }) => source)).toEqual(['kakao', 'naver'])
  })

  it('prefers the chosen map inside the requested area and falls back when only the other matched', async () => {
    stubServices({
      naver: [{ title: '공차', address: '부산 해운대구 우동' }],
      kakao: [{ place_name: '공차 성수점', address_name: SEOUL }],
    })
    const { matches: wrongArea } = await findPlacesNamed('공차', '성수동', 6000, 'naver')
    expect(wrongArea.map(({ source }) => source)).toEqual(['kakao', 'naver'])

    stubServices({
      naver: [{ title: '공차 성수점', address: SEOUL }],
      kakao: [{ place_name: '공차', address_name: SEOUL }],
    })
    const { matches: preferNaver } = await findPlacesNamed('공차', '성수동', 6000, 'naver')
    expect(preferNaver[0].source).toBe('naver')

    const { matches: preferKakao } = await findPlacesNamed('공차', '성수동', 6000, 'kakao')
    expect(preferKakao[0].source).toBe('kakao')

    stubServices({ naver: [], kakao: [{ place_name: '서울숲', address_name: SEOUL }] })
    const { matches: fallback } = await findPlacesNamed('서울숲', '성수동', 6000, 'naver')
    expect(fallback[0].source).toBe('kakao')
  })

  it('lists a place both services know once', () => {
    const at = (name: string, source: 'naver' | 'kakao') => ({ name, address: SEOUL, source })
    expect(
      deduplicatePlaceResults([at('서울 숲', 'naver')], [at('서울숲', 'kakao'), at('어니언', 'kakao')])
    ).toEqual([at('서울 숲', 'naver'), at('어니언', 'kakao')])
  })
})

describe('isNameMatch', () => {
  const SEONGSU = '서울 성수동 서울특별시 성동구 성수동2가'

  it.each([
    ['어니언 성수', '어니언', SEONGSU],
    ['어니언', '어니언 성수점', SEONGSU],
    ['대림창고', '성수동 대림창고', SEONGSU],
    ['해운대 해수욕장', '해운대해수욕장', '부산광역시 해운대구'],
    ['국립현대미술관 서울', '국립현대미술관 서울관', '서울 종로구'],
    ['부산 톤쇼우', '톤쇼우 광안점', '부산광역시 수영구 광안동'],
    ['어니언 성수', '어니언 본점', SEONGSU],
    ['씨라이프 부산아쿠아리움', '씨라이프부산아쿠아리움', '부산 해운대구'],
  ])('takes %s and %s for one place', (proposed, found, location) => {
    expect(isNameMatch(proposed, found, location)).toBe(true)
  })

  it.each([
    ['도산공원', '도산공원교차로', '서울 강남구 신사동'],
    ['경의선책거리', 'GS25 경의선책거리점', '홍대 서울특별시 마포구'],
    ['서울숲', '서울숲 카페', SEONGSU],
    ['성수 카페', '카페 성수점', SEONGSU],
    ['스타벅스 성수역점', '스타벅스 서울숲점', SEONGSU],
    ['해운대 해수욕장', '송정해수욕장', '부산광역시 해운대구 송정동'],
    ['망원시장', '마포시장', '망원동 서울 마포구 망원동'],
    ['국립현대미술관 서울', '국립현대미술관 과천관', '경기도 과천시', '서울'],
    ['아크앤북 서점', '아크앤북', SEONGSU],
    ['없는카페ZZZ', '카페', ''],
    ['!!', '??', ''],
  ])('does not take %s for %s', (proposed, found, location, area = '') => {
    expect(isNameMatch(proposed, found, location, area)).toBe(false)
  })
})

describe('keepOneArea', () => {
  const at = (address: string) => ({ name: address, address, source: 'naver' as const })
  const seongsu = at('서울특별시 성동구 성수동2가')
  const ttukseom = at('서울 성동구 성수동1가')
  const gangnam = at('서울특별시 강남구 신사동')
  const busan = at('부산광역시 해운대구 우동')
  const busanLong = at('부산 해운대구 중동')

  it.each([
    ['a wrong first result', '', [busan, seongsu, gangnam], [seongsu, gangnam]],
    ['the area they asked for', '성수동', [gangnam, seongsu, ttukseom], [seongsu, ttukseom]],
    ['nothing when all of it is elsewhere', '성수동', [gangnam], []],
    ['the asked area over a wrong majority', '해운대', [gangnam, seongsu, busan], [busan]],
    ['new towns by their own name', '성수신도시', [gangnam, seongsu], [seongsu]],
    ['a whole city', '부산', [seongsu, busan, busanLong], [busan, busanLong]],
    ['a city and a district', '부산 해운대', [seongsu, seongsu, busan, busanLong], [busan, busanLong]],
    ['the province for names not in addresses', '홍대입구', [gangnam, seongsu, busan], [gangnam, seongsu]],
  ])('keeps %s', (_name, area, places, expected) => {
    expect(keepOneArea(places, area)).toEqual(expected)
  })
})
