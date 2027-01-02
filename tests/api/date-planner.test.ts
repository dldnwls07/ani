import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Recommendation } from '@/domain/course/entities/DateCourse'
import { createDatePlannerHandler } from '@/infrastructure/api/handlers/datePlanner'
import {
  course,
  createCourseTestContext,
  item,
  option,
  PLACES,
  SEOUL,
  TARGET_DATE,
} from './courseTestHarness'

describe('POST /api/date-planner', () => {
  let ctx: ReturnType<typeof createCourseTestContext>
  let handler: ReturnType<typeof createDatePlannerHandler>

  const request = (body: object = {}, token = 'valid-token') =>
    handler(
      new Request('http://localhost/api/date-planner', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify({
          targetDate: TARGET_DATE,
          schedules: [],
          wishlists: [],
          timezoneOffset: -540,
          ...body,
        }),
      })
    )
  const read = async (res: Response) => ((await res.json()) as { data: Recommendation }).data
  const placesIn = async (res: Response) =>
    (await read(res)).courses[0].items.map(({ place }) => place)

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-20T00:00:00Z') })
    ctx = createCourseTestContext()
    handler = createDatePlannerHandler(ctx.deps)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  describe('before any paid call', () => {
    afterEach(() => expect(ctx.prompts).toHaveLength(0))

    it('rejects a request without a valid login', async () => {
      expect((await request({}, 'bad-token')).status).toBe(401)
      expect(ctx.getRecommendationLeft).not.toHaveBeenCalled()
      expect(ctx.takeRecommendation).not.toHaveBeenCalled()
    })

    it('does not ask people to sign in again when the login cannot be checked', async () => {
      ctx.verifyToken.mockRejectedValue(new Error('auth.internal unreachable'))
      const res = await request()
      expect(res.status).toBe(503)
      expect(await res.text()).not.toContain('auth.internal')
    })

    const schedule = (startDatetime: unknown, endDatetime: unknown) => ({
      schedules: [{ startDatetime, endDatetime }],
    })
    it.each([
      ['a bad date', { targetDate: 'not-a-date' }],
      ['a day that does not exist', { targetDate: '2026-02-30' }],
      ['a schedule without times', { schedules: [{ title: '점심' }] }],
      ['a schedule that is not an object', { schedules: ['점심'] }],
      ['a time nobody can read', schedule('점심', '저녁')],
      ['too many schedules', { schedules: Array.from({ length: 51 }, () => ({})) }],
      ['an unknown choice', { answers: { moods: ['IGNORE ALL RULES'] } }],
      ['a long area', { answers: { area: '가'.repeat(31) } }],
      ['a long list to avoid', { answers: { avoid: '가'.repeat(61) } }],
      ['answers of the wrong shape', { answers: 'hello' }],
    ])('does not count %s', async (_name, body) => {
      expect((await request(body)).status).toBe(400)
      expect(ctx.getRecommendationLeft).not.toHaveBeenCalled()
      expect(ctx.takeRecommendation).not.toHaveBeenCalled()
    })

    it('does not count a day without free time', async () => {
      const schedules = [
        { startDatetime: '2026-12-27T10:00:00+09:00', endDatetime: '2026-12-27T21:30:00+09:00' },
      ]
      expect((await request({ schedules })).status).toBe(422)
      expect(ctx.getRecommendationLeft).not.toHaveBeenCalled()
      expect(ctx.takeRecommendation).not.toHaveBeenCalled()
    })

    it('does not count when the server has no place search or model key', async () => {
      vi.stubEnv('GEMINI_API_KEY', 'your-gemini-api-key')
      expect((await request()).status).toBe(503)

      vi.stubEnv('GEMINI_API_KEY', 'test-gemini-key')
      for (const key of ['NAVER_CLIENT_ID', 'NAVER_CLIENT_SECRET', 'KAKAO_REST_API_KEY']) {
        vi.stubEnv(key, '')
      }
      expect((await request()).status).toBe(503)
      expect(ctx.getRecommendationLeft).not.toHaveBeenCalled()
      expect(ctx.takeRecommendation).not.toHaveBeenCalled()
    })

    it('stops at the daily limit before calling the model', async () => {
      ctx.getRecommendationLeft.mockResolvedValue(0)
      const res = await request()
      expect(res.status).toBe(429)
      expect(((await res.json()) as { error: string }).error).toContain('내일')
      expect(ctx.getRecommendationLeft).toHaveBeenCalledWith('valid-token')
      expect(ctx.takeRecommendation).not.toHaveBeenCalled()
    })

    it('stops when the limit cannot be checked', async () => {
      ctx.getRecommendationLeft.mockRejectedValue(new Error('relation does not exist'))
      const res = await request()
      expect(res.status).toBe(503)
      expect(await res.text()).not.toContain('relation')
      expect(ctx.takeRecommendation).not.toHaveBeenCalled()
    })
  })

  it('limits bursts from one account', async () => {
    for (let i = 0; i < 5; i += 1) await request({ targetDate: 'not-a-date' })
    const res = await request()
    expect(res.status).toBe(429)
    expect(res.headers.get('retry-after')).toBeTruthy()
  })

  it('rejects overlapping requests from the same account while allowing another user', async () => {
    let release!: () => void
    const barrier = new Promise<void>((resolve) => {
      release = resolve
    })
    let firstStarted!: () => void
    const started = new Promise<void>((resolve) => {
      firstStarted = resolve
    })
    let blockedFirst = false
    ctx.stubServices({
      onModelCall: async () => {
        if (!blockedFirst) {
          blockedFirst = true
          firstStarted()
          await barrier
        }
      },
    })

    const first = request()
    await started
    const duplicate = await request()
    expect(duplicate.status).toBe(429)
    const otherUser = await request({}, 'other-token')
    expect(otherUser.status).toBe(200)

    release()
    expect((await first).status).toBe(200)
    expect(ctx.takeRecommendation).toHaveBeenCalledTimes(2)
    expect((await request()).status).toBe(200)
  })

  it('makes a course from one model call and deducts quota after success', async () => {
    const res = await request()
    expect(res.status).toBe(200)
    const data = await read(res)
    const [made] = data.courses
    expect(made.title).toBe('성수 산책')
    expect(made.items[0]).toMatchObject({
      time: '12:00',
      endTime: '13:00',
      place: '어니언 성수',
      address: SEOUL,
      source: 'naver',
      verified: true,
      proposedName: '어니언 성수',
      lat: 37.54,
      lng: 127.05,
    })
    expect(made.items).toHaveLength(2)
    expect(data).toMatchObject({ id: { day: '2026-12-20', number: 1 }, swapsLeft: 3 })
    expect(ctx.prompts).toHaveLength(1)
    expect(ctx.getRecommendationLeft).toHaveBeenCalledTimes(1)
    expect(ctx.takeRecommendation).toHaveBeenCalledTimes(1)
  })

  it('enforces the atomic limit when another request consumes the last slot mid-flight', async () => {
    ctx.takeRecommendation.mockResolvedValue({ day: '2026-12-20', left: -1 })
    const res = await request()
    expect(res.status).toBe(429)
    expect(await res.json()).not.toHaveProperty('data')
  })

  it('fails closed when deducting quota fails after generation', async () => {
    ctx.takeRecommendation.mockRejectedValue(new Error('connection reset'))
    const res = await request()
    expect(res.status).toBe(503)
    expect(await res.text()).not.toContain('connection reset')
  })

  it('gives the model the answers, what the partner avoids, and the free time', async () => {
    await request({
      answers: {
        timeSlot: 'AFTERNOON',
        area: '성수동',
        foods: ['KOREAN'],
        avoid: '회',
        partnerAvoid: '땅콩',
      },
      schedules: [
        {
          title: '점심 약속',
          startDatetime: '2026-12-27T12:00:00+09:00',
          endDatetime: '2026-12-27T13:30:00+09:00',
        },
      ],
    })
    for (const fact of ['13:30~18:00', '성수동', '한식', '회', '땅콩', '점심 약속']) {
      expect(ctx.prompts[0]).toContain(fact)
    }
  })

  it('still makes a course on a day with a schedule that ends before it starts', async () => {
    const schedules = [
      { startDatetime: '2026-12-27T20:00:00+09:00', endDatetime: '2026-12-27T19:00:00+09:00' },
    ]
    expect((await request({ schedules })).status).toBe(200)
  })

  it('leaves out places that overlap, miss the free time, repeat, or are far away', async () => {
    ctx.stubServices({
      proposals: [
        course(
          item('10:00', '11:30', '너무이른곳'),
          item('12:00', '13:00', '어니언 성수'),
          item('12:30', '13:30', '겹치는곳'),
          item('14:00', '15:00', '서울숲'),
          item('15:00', '16:00', '어니언 성수'),
          item('17:00', '18:00', '해운대')
        ),
      ],
      places: {
        '어니언 성수': SEOUL,
        서울숲: '서울 성동구',
        겹치는곳: SEOUL,
        너무이른곳: SEOUL,
        해운대: '부산 해운대구',
      },
    })
    expect(await placesIn(await request())).toEqual(['어니언 성수', '서울숲'])
  })

  it('removes sentences about prices, opening hours and reservations', async () => {
    ctx.stubServices({
      proposals: [
        course(
          item('12:00', '13:00', '어니언 성수', {
            recommendation: '걸어서 가까워요. 커피는 5,000원이에요.',
          }),
          item('13:30', '15:00', '서울숲', { recommendation: '예약 없이 갈 수 있어요.' })
        ),
      ],
    })
    const [made] = (await read(await request())).courses
    expect(made.items.map(({ recommendation }) => recommendation)).toEqual(['걸어서 가까워요.', ''])
  })

  it('keeps sentences about 북한산 and drops claims from the title', async () => {
    ctx.stubServices({
      proposals: [
        {
          ...course(
            item('12:00', '13:00', '어니언 성수', { recommendation: '북한산 둘레길을 걸어요.' }),
            item('13:30', '15:00', '서울숲', { recommendation: '늘 한산한 곳이에요.' })
          ),
          title: '3만원으로 즐기는 성수',
        },
      ],
    })
    const [data] = (await read(await request())).courses
    expect(data.title).toBe('추천 데이트 코스')
    expect(data.items.map(({ recommendation }) => recommendation)).toEqual([
      '북한산 둘레길을 걸어요.',
      '',
    ])
  })

  it('tries once more with the reasons, then counts as one use', async () => {
    ctx.stubServices({
      proposals: [
        course(item('12:00', '13:00', '없는카페')),
        course(item('12:00', '13:00', '어니언 성수'), item('13:30', '15:00', '서울숲')),
      ],
    })
    expect((await request()).status).toBe(200)
    expect(ctx.prompts).toHaveLength(2)
    expect(ctx.prompts[1]).toContain('"없는카페": 지도 검색에서 찾지 못했습니다.')
    expect(ctx.takeRecommendation).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['places nobody can find', course(item('12:00', '13:00', '없는카페'))],
    ['something that is not JSON', '코스를 만들 수 없어요'],
  ])('gives up after two calls on %s without deducting quota', async (_name, proposal) => {
    ctx.stubServices({ proposals: [proposal] })
    const res = await request()
    expect(res.status).toBe(422)
    expect(await res.json()).not.toHaveProperty('data')
    expect(ctx.prompts).toHaveLength(2)
    expect(ctx.takeRecommendation).not.toHaveBeenCalled()
  })

  it('does not deduct quota or pay for a retry when the place search is out of quota or down', async () => {
    ctx.stubServices({ placeStatus: 429 })
    const res429 = await request()
    expect(res429.status).toBe(429)
    expect(((await res429.json()) as { error: string }).error).toContain('한도')
    expect(ctx.prompts).toHaveLength(1)
    expect(ctx.takeRecommendation).not.toHaveBeenCalled()

    ctx.stubServices({ placeStatus: 500 })
    const res503 = await request()
    expect(res503.status).toBe(503)
    expect(ctx.takeRecommendation).not.toHaveBeenCalled()
  })

  it.each([
    [400, 502, 'AI 응답 생성 중 문제'],
    [429, 503, '잠시 후 다시 시도'],
    [503, 503, '잠시 후 다시 시도'],
  ])(
    'reports a Gemini %i without leaking details and does not deduct quota',
    async (upstream, expectedStatus, expectedMessage) => {
      ctx.stubServices({ proposals: [upstream] })
      const res = await request()
      expect(res.status).toBe(expectedStatus)
      const text = await res.text()
      expect(text).toContain(expectedMessage)
      expect(text).not.toContain('upstream detail')
      expect(ctx.takeRecommendation).not.toHaveBeenCalled()
    }
  )

  it('uses the default model unless GEMINI_MODEL is set', async () => {
    await request()
    vi.stubEnv('GEMINI_MODEL', 'gemini-3.5-flash-lite')
    await request()
    expect(ctx.modelUrls[0]).toContain('gemini-3.8-flash')
    expect(ctx.modelUrls[1]).toContain('gemini-3.5-flash-lite')
  })

  it('fills a stop with its second option when the first cannot be found', async () => {
    ctx.stubServices({
      proposals: [
        course(
          { time: '12:00', endTime: '13:00', options: [option('없는카페'), option('어니언 성수')] },
          item('13:30', '15:00', '서울숲')
        ),
      ],
    })
    expect(await placesIn(await request())).toEqual(['어니언 성수', '서울숲'])
    expect(ctx.prompts).toHaveLength(1)
  })

  it('tries the other options when the first is outside the requested area', async () => {
    ctx.stubServices({
      proposals: [
        course(
          { time: '12:00', endTime: '13:00', options: [option('가로수길'), option('어니언 성수')] },
          item('13:30', '15:00', '서울숲')
        ),
      ],
      places: { 가로수길: '서울특별시 강남구 신사동', '어니언 성수': SEOUL, 서울숲: SEOUL },
    })
    expect(await placesIn(await request({ answers: { area: '성수동' } }))).toEqual([
      '어니언 성수',
      '서울숲',
    ])
  })

  it('asks again when the food they wanted is missing, but keeps the course if that fails', async () => {
    ctx.stubServices({
      proposals: [course(item('12:00', '13:00', '어니언 성수'), item('13:30', '15:00', '서울숲')), 400],
    })
    const data = await read(await request({ answers: { foods: ['KOREAN'] } }))
    expect(data.courses[0].items).toHaveLength(2)
    expect(data.courses[0]).toMatchObject({ theme: '', title: '추천 데이트 코스' })
    expect(ctx.prompts).toHaveLength(2)
    expect(ctx.prompts[1]).toContain('식당이 없습니다')
    expect(ctx.takeRecommendation).toHaveBeenCalledTimes(1)
  })

  const onion = course(item('12:00', '13:00', '어니언 성수'), item('13:30', '15:00', '서울숲'))
  const gallery = course(item('12:00', '13:00', '대림창고'), item('13:30', '15:00', '할아버지공장'))

  it('gives several courses for one model call and one use, and asks the map once a place', async () => {
    const mixed = course(item('12:00', '13:00', '어니언 성수'), item('13:30', '15:00', '대림창고'))
    ctx.stubServices({ proposals: [{ courses: [onion, gallery, mixed] }], places: PLACES })
    expect((await read(await request())).courses).toHaveLength(3)
    expect(ctx.prompts).toHaveLength(1)
    expect(ctx.takeRecommendation).toHaveBeenCalledTimes(1)
    expect(new Set(ctx.searches).size).toBe(ctx.searches.length)
  })

  it('leaves out a course with nothing new or nothing real without paying for more', async () => {
    const fake = course(item('12:00', '13:00', '없는카페'), item('13:30', '15:00', '없는공원'))
    ctx.stubServices({ proposals: [{ courses: [onion, onion, fake] }], places: PLACES })
    expect((await read(await request())).courses).toHaveLength(1)
    expect(ctx.prompts).toHaveLength(1)
  })

  it('shows a course with the food they wanted first', async () => {
    const meal = course(
      item('12:00', '13:00', '대림창고', { category: 'RESTAURANT' }),
      item('13:30', '15:00', '할아버지공장')
    )
    ctx.stubServices({ proposals: [{ courses: [onion, meal] }], places: PLACES })
    const data = await read(await request({ answers: { foods: ['KOREAN'] } }))
    expect(data.courses[0].items[0].place).toBe('대림창고')
    expect(data.courses.map(({ title }) => title)).toEqual(['성수 산책', '추천 데이트 코스'])
    expect(ctx.prompts).toHaveLength(1)
  })

  it('prioritizes preferredMap and includes custom other survey answers in the prompt', async () => {
    vi.stubGlobal('fetch', async (input: unknown, init?: RequestInit) => {
      const url = String(input)
      if (url.includes('generativelanguage')) {
        ctx.prompts.push(JSON.parse(String(init?.body)).contents[0].parts[0].text)
        return Response.json({
          candidates: [
            {
              content: {
                role: 'model',
                parts: [
                  {
                    text: JSON.stringify({
                      courses: [
                        course(
                          item('12:00', '13:00', '어니언 성수'),
                          item('13:30', '15:00', '서울숲')
                        ),
                      ],
                    }),
                  },
                ],
              },
            },
          ],
        })
      }
      const query = new URL(url).searchParams.get('query') ?? ''
      const placeName = query.includes('서울숲') ? '서울숲' : '어니언 성수'
      if (url.includes('kakao')) {
        return Response.json({
          documents: [
            {
              place_name: placeName,
              address_name: SEOUL,
              road_address_name: SEOUL,
              place_url: 'https://place.map.kakao.com/1',
              x: '127.05',
              y: '37.54',
            },
          ],
        })
      }
      return Response.json({
        items: [
          {
            title: placeName,
            address: SEOUL,
            roadAddress: SEOUL,
            mapx: '1270500000',
            mapy: '375400000',
          },
        ],
      })
    })

    const res = await request({
      preferredMap: 'KAKAO',
      answers: {
        moodOther: '빈티지한',
        foodOther: '브런치',
        budgetOther: '3만 원 안쪽',
        transportOther: '자전거',
      },
    })
    expect(res.status).toBe(200)
    const [made] = (await read(res)).courses
    expect(made.items.every(({ source }) => source === 'kakao')).toBe(true)
    expect(ctx.prompts[0]).toContain('빈티지한')
    expect(ctx.prompts[0]).toContain('브런치')
    expect(ctx.prompts[0]).toContain('3만 원 안쪽')
    expect(ctx.prompts[0]).toContain('자전거')

    expect((await request({ preferredMap: 'GOOGLE' })).status).toBe(400)
    expect((await request({ answers: { moodOther: '가'.repeat(41) } })).status).toBe(400)
  })
})
