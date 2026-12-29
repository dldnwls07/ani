import { afterEach, describe, expect, it, vi } from 'vitest'
import { ChatUseCase } from '@/application/chat/usecases/ChatUseCase'
import { DatePlannerUseCase } from '@/application/schedule/usecases/DatePlannerUseCase'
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
  vi.unstubAllGlobals()
  configureRuntime({ apiBaseUrl: '' })
})

describe('ApiClient', () => {
  it('calls the same origin by default and the configured origin on native', async () => {
    const fetchMock = stubFetch(200, { data: '안녕' })
    const chat = new ChatUseCase(new ApiClient(authWith('token')))

    expect(await chat.getAIResponse('hi')).toEqual({ data: '안녕', error: null })
    expect(fetchMock.mock.calls[0][0]).toBe('/api/chat')

    configureRuntime({ apiBaseUrl: 'https://api.example.com' })
    await chat.getAIResponse('hi')
    expect(fetchMock.mock.calls[1][0]).toBe('https://api.example.com/api/chat')
    expect(fetchMock.mock.calls[1][1].headers).toMatchObject({ Authorization: 'Bearer token' })
  })

  it('does not send a request without a session', async () => {
    const fetchMock = stubFetch(200, {})
    const result = await new ApiClient(authWith(null)).post('/api/chat', {})
    expect(result.error).toBe('로그인이 필요합니다.')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('returns the server error message', async () => {
    stubFetch(429, { error: '요청이 많습니다.' })
    expect(await new ApiClient(authWith('token')).post('/api/chat', {})).toEqual({
      data: null,
      error: '요청이 많습니다.',
    })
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

  it('sends only what the target day needs, no private details, and reports verification from the server', async () => {
    const secretSeries: Schedule = {
      ...schedule('secret series', 20, 'PRIVATE'),
      recurrenceRule: 'FREQ=WEEKLY',
    }
    const fetchMock = stubFetch(200, {
      data: { title: '코스', items: [] },
      meta: { verified: true },
    })
    const planner = new DatePlannerUseCase(
      {
        findByRange: async () => ({ data: [schedule('a', 27), schedule('b', 28), schedule('secret', 27, 'PRIVATE'), secretSeries],
          error: null,
        }),
      } as unknown as IScheduleRepository,
      { findByCoupleId: async () => ({ data: [], error: null }) } as unknown as IWishlistRepository,
      new ApiClient(authWith('token'))
    )

    const { data } = await planner.getAIRecommendation('c1', '2026-12-27')
    const body = JSON.parse(String(fetchMock.mock.calls[0][1].body))
    const time = { startDatetime: at(27, 14), endDatetime: at(27, 16) }
    expect(body.schedules).toEqual([
      { ...time, title: 'a', locationData: { name: 'place' } },
      time,
      time,
    ])
    expect(data?.verified).toBe(true)
  })
})

describe('localDate', () => {
  it('rejects impossible dates and rolls over midnight', () => {
    expect(parseLocalDateString('2026-02-30')).toBeNull()
    expect(parseLocalDateString('2026-02-28')?.getDate()).toBe(28)
    expect(getNextHalfHour(new Date(2026, 0, 1, 23, 45))).toBe('00:00')
  })
})
