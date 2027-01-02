import { act, renderHook } from '@testing-library/react-native'
import { useAuthStore } from '@/hooks/useAuthStore'
import { useCoupleStore } from '@/hooks/useCoupleStore'
import { useScheduleRevision } from '@/hooks/useScheduleRevision'
import { useSchedules } from '@/hooks/useSchedules'
import {
  deviceCalendarUseCase,
  realtimeClient,
  scheduleCacheUseCase,
  scheduleUseCase,
} from '@/infrastructure/di/usecases'

jest.mock('@/infrastructure/di/usecases', () => ({
  realtimeClient: { subscribeToCoupleTable: jest.fn(() => () => {}) },
  scheduleUseCase: { getSchedules: jest.fn() },
  deviceCalendarUseCase: { getEvents: jest.fn() },
  scheduleCacheUseCase: {
    getMemory: jest.fn(() => null),
    loadPersisted: jest.fn(async () => null),
    save: jest.fn(),
  },
}))

const getSchedules = jest.mocked(scheduleUseCase.getSchedules)
const getEvents = jest.mocked(deviceCalendarUseCase.getEvents)
const cache = jest.mocked(scheduleCacheUseCase)
const at = (id: string, hour: number) =>
  ({ id, startDatetime: new Date(2027, 0, 5, hour).toISOString() }) as never
const range = { start: new Date(2027, 0, 5), end: new Date(2027, 0, 6) }
const nextRange = { start: new Date(2027, 0, 6), end: new Date(2027, 0, 7) }

beforeEach(() => {
  useAuthStore.setState({ user: { id: 'me' } as never })
  useCoupleStore.setState({ couple: { id: 'couple' } as never })
  getSchedules.mockReset().mockResolvedValue({ data: [at('ours', 18)], error: null })
  getEvents.mockReset().mockResolvedValue({ data: [at('phone', 9)], error: null })
  cache.getMemory.mockReset().mockReturnValue(null)
  cache.loadPersisted.mockReset().mockResolvedValue(null)
  cache.save.mockReset()
})
afterEach(() => jest.useRealTimers())

it('shows copied events among the schedules', async () => {
  const { result } = await renderHook(() => useSchedules(range))
  expect(result.current.schedules.map(({ id }) => id)).toEqual(['phone', 'ours'])
})

it('keeps the schedules when only the copied events fail', async () => {
  getEvents.mockResolvedValue({ data: null, error: 'offline' })
  const { result } = await renderHook(() => useSchedules(range))
  expect(result.current.schedules.map(({ id }) => id)).toEqual(['ours'])
  expect(result.current.error).toMatch(/아이폰 달력/)
})

it('loads once for a calendar that arrives event by event', async () => {
  jest.useFakeTimers()
  await renderHook(() => useSchedules(range))
  const copies = jest
    .mocked(realtimeClient.subscribeToCoupleTable)
    .mock.calls.findLast(([{ table }]) => table === 'external_events')?.[0]
  getSchedules.mockClear()
  await act(async () => {
    for (let count = 0; count < 600; count++) copies?.onUpsert({} as never)
    jest.advanceTimersByTime(1000)
  })
  expect(getSchedules).toHaveBeenCalledTimes(1)
})

it('serves memory cache immediately, keeps persisted schedules offline, and prefetches adjacent ranges', async () => {
  const cached = [at('cached', 12)]
  const revision = useScheduleRevision.getState().revision
  cache.getMemory.mockReturnValue({ schedules: cached, revision })
  getSchedules.mockResolvedValueOnce({ data: null, error: 'offline' })
  const { result } = await renderHook(() => useSchedules(range))
  expect(result.current.schedules).toEqual(cached)
  expect(result.current.error).toMatch(/offline/)

  cache.getMemory.mockReturnValue(null)
  cache.loadPersisted.mockResolvedValueOnce([at('disk', 10)])
  getSchedules
    .mockResolvedValueOnce({ data: null, error: 'offline' })
  const offline = await renderHook(() => useSchedules(nextRange))
  expect(offline.result.current.schedules.map(({ id }) => id)).toEqual(['disk'])
  expect(offline.result.current.error).toMatch(/offline/)

  getSchedules.mockResolvedValue({ data: [at('fresh', 18)], error: null })
  await renderHook(() => useSchedules(range, [nextRange]))
  expect(cache.save).toHaveBeenCalledWith(
    { coupleId: 'couple', userId: 'me' },
    `${range.start.getTime()}-${range.end.getTime()}`,
    [at('phone', 9), at('fresh', 18)],
    revision
  )
  expect(cache.save).toHaveBeenCalledWith(
    { coupleId: 'couple', userId: 'me' },
    `${nextRange.start.getTime()}-${nextRange.end.getTime()}`,
    [at('phone', 9), at('fresh', 18)],
    revision
  )
})
