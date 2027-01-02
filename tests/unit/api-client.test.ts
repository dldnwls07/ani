import { afterEach, describe, expect, it, vi } from 'vitest'
import { DatePlannerUseCase } from '@/application/course/usecases/DatePlannerUseCase'
import { PlaceSearchUseCase } from '@/application/course/usecases/PlaceSearchUseCase'
import { Schedule, ScheduleType } from '@/domain/schedule/entities/Schedule'
import { IScheduleRepository } from '@/domain/schedule/repositories/IScheduleRepository'
import { getNextHalfHour, parseLocalDateString } from '@/domain/shared/localDate'
import { IAuthRepository } from '@/domain/user/repositories/IAuthRepository'
import { IWishlistRepository } from '@/domain/wishlist/repositories/IWishlistRepository'
import { configureRuntime } from '@/infrastructure/config/runtime'
import { ApiClient } from '@/infrastructure/http/ApiClient'

function authWith(accessToken: string | null): IAuthRepository {
  return {
    getSession: async () => ({
      data: accessToken ? { accessToken, user: { id: 'u1' } } : null,
      error: null,
    }),
  } as unknown as IAuthRepository
}

function stubFetch(status: number, payload: unknown) {
  const fetchMock = vi.fn(async (_url: string, _init: RequestInit) =>
    Response.json(payload, { status })
  )
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

afterEach(() => {
  configureRuntime({ apiBaseUrl: '' })
  vi.useRealTimers()
})

describe('ApiClient', () => {
  it('calls the same origin by default and the configured origin on native', async () => {
    const fetchMock = stubFetch(200, { data: '안녕' })
    const client = new ApiClient(authWith('token'))

    expect((await client.post('/api/date-planner', {})).error).toBeNull()
    expect(fetchMock.mock.calls[0][0]).toBe('/api/date-planner')

    configureRuntime({ apiBaseUrl: 'https://api.example.com' })
    await client.post('/api/date-planner', {})
    expect(fetchMock.mock.calls[1][0]).toBe('https://api.example.com/api/date-planner')
    expect(fetchMock.mock.calls[1][1].headers).toMatchObject({ Authorization: 'Bearer token' })
  })

  it('does not send a request without a session', async () => {
    const fetchMock = stubFetch(200, {})
    const result = await new ApiClient(authWith(null)).post('/api/date-planner', {})
    expect(result.error).toBe('로그인이 필요합니다.')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('returns the server error message', async () => {
    stubFetch(429, { error: '요청이 많습니다.' })
    expect(await new ApiClient(authWith('token')).post('/api/date-planner', {})).toEqual({
      data: null,
      error: '요청이 많습니다.',
    })
  })

  it.each([
    ['a page instead of JSON', '<html>Bad gateway</html>'],
    ['JSON that is not an object', 'null'],
  ])('does not take %s for an answer', async (_name, text) => {
    vi.stubGlobal('fetch', async () => new Response(text))
    const result = await new ApiClient(authWith('token')).post('/api/date-planner', {})
    expect(result).toMatchObject({ data: null, error: expect.stringContaining('읽지 못했습니다') })
  })

  it('stops waiting for a server that never answers', async () => {
    vi.useFakeTimers()
    vi.stubGlobal(
      'fetch',
      (_url: string, { signal }: { signal: AbortSignal }) =>
        new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason)))
    )
    const result = new ApiClient(authWith('token')).post('/api/date-planner', {})
    await vi.advanceTimersByTimeAsync(90_000)
    expect((await result).error).toContain('너무 늦어')
  })
})

describe('DatePlannerUseCase', () => {
  const at = (day: number, hour: number) => new Date(2026, 11, day, hour).toISOString()
  const schedule = (id: string, day: number, scheduleType: ScheduleType = 'SHARED') =>
    ({
      id,
      title: id,
      description: 'notes',
      locationData: { name: 'place' },
      startDatetime: at(day, 14),
      endDatetime: at(day, 16),
      scheduleType,
    }) as Schedule

  it('sends only what the target day needs, and no private details', async () => {
    const secretSeries: Schedule = {
      ...schedule('secret series', 20, 'PRIVATE'),
      recurrenceRule: 'FREQ=WEEKLY',
    }
    const fetchMock = stubFetch(200, {
      data: { id: { day: '2026-12-27', number: 1 }, courses: [], swapsLeft: 3 },
    })
    const planner = new DatePlannerUseCase(
      {
        findByRange: async () => ({ data: [schedule('a', 27), schedule('b', 28), schedule('secret', 27, 'PRIVATE'), secretSeries],
          error: null,
        }),
      } as unknown as IScheduleRepository,
      {
        findByRange: async () => ({
          data: [
            { ...schedule('dentist', 27), isExternal: true, isAllDay: false },
            { ...schedule('birthday', 27), isExternal: true, isAllDay: true },
          ],
          error: null,
        }),
        replaceMine: async () => ({ data: undefined, error: null }),
      },
      { findByCoupleId: async () => ({ data: [], error: null }) } as unknown as IWishlistRepository,
      new ApiClient(authWith('token'))
    )

    const { error } = await planner.getAIRecommendation('c1', '2026-12-27')
    const body = JSON.parse(String(fetchMock.mock.calls[0][1].body))
    const time = { startDatetime: at(27, 14), endDatetime: at(27, 16) }
    expect(body.schedules).toEqual([
      { ...time, title: 'a', locationData: { name: 'place' } },
      time,
      time,
      time,
    ])
    expect(error).toBeNull()
  })
})

describe('PlaceSearchUseCase', () => {
  it('skips blank queries, normalizes spaces, rejects overlong input, and propagates errors', async () => {
    const post = vi.fn().mockResolvedValue({
      data: { data: [{ name: '서울숲', address: '서울', source: 'kakao' }] },
      error: null,
    })
    const useCase = new PlaceSearchUseCase({ post })

    expect(await useCase.search('   ')).toEqual({ data: [], error: null })
    expect(await useCase.search('가'.repeat(101))).toMatchObject({ data: null, error: expect.any(String) })
    expect(post).not.toHaveBeenCalled()

    expect(await useCase.search('  서울   숲 ')).toEqual({
      data: [{ name: '서울숲', address: '서울', source: 'kakao' }],
      error: null,
    })
    expect(post).toHaveBeenCalledWith('/api/places/search', { query: '서울 숲' })

    post.mockResolvedValueOnce({ data: null, error: '잠시 후 다시 시도해 주세요.' })
    expect(await useCase.search('서울숲')).toEqual({
      data: null,
      error: '잠시 후 다시 시도해 주세요.',
    })
  })
})

describe('localDate', () => {
  it('rejects impossible dates and rolls over midnight', () => {
    expect(parseLocalDateString('2026-02-30')).toBeNull()
    expect(parseLocalDateString('2026-02-28')?.getDate()).toBe(28)
    expect(getNextHalfHour(new Date(2026, 0, 1, 23, 45))).toBe('00:00')
  })
})
