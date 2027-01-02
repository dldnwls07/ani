import { act, renderHook } from '@testing-library/react-native'
import { useCoupleStore } from '@/hooks/useCoupleStore'
import { useSchedules } from '@/hooks/useSchedules'
import { deviceCalendarUseCase, realtimeClient, scheduleUseCase } from '@/infrastructure/di/usecases'

jest.mock('@/infrastructure/di/usecases', () => ({
  realtimeClient: { subscribeToCoupleTable: jest.fn(() => () => {}) },
  scheduleUseCase: { getSchedules: jest.fn() },
  deviceCalendarUseCase: { getEvents: jest.fn() },
}))

const getSchedules = jest.mocked(scheduleUseCase.getSchedules)
const getEvents = jest.mocked(deviceCalendarUseCase.getEvents)
const at = (id: string, hour: number) =>
  ({ id, startDatetime: new Date(2027, 0, 5, hour).toISOString() }) as never
const range = { start: new Date(2027, 0, 5), end: new Date(2027, 0, 6) }

beforeEach(() => {
  useCoupleStore.setState({ couple: { id: 'couple' } as never })
  getSchedules.mockReset().mockResolvedValue({ data: [at('ours', 18)], error: null })
  getEvents.mockReset().mockResolvedValue({ data: [at('phone', 9)], error: null })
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
