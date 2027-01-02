import { act, renderHook } from '@testing-library/react-native'
import { useDayRoute } from '@/hooks/useDayRoute'
import { placeSearchUseCase } from '@/infrastructure/di/usecases'

jest.mock('@/infrastructure/di/usecases', () => ({ placeSearchUseCase: { locate: jest.fn() } }))
const locate = jest.mocked(placeSearchUseCase.locate)

it('shows a route only on the day it was asked for', async () => {
  let finish: (result: Awaited<ReturnType<typeof locate>>) => void = () => {}
  locate.mockReturnValue(new Promise((resolve) => (finish = resolve)))
  const { result, rerender } = await renderHook(({ day }: { day: string }) => useDayRoute(day), {
    initialProps: { day: '2027-01-03' },
  })
  await act(async () => void result.current.open(['서울숲', '우리집']))
  expect(result.current.isLoading).toBe(true)

  await rerender({ day: '2027-01-04' })
  await act(async () =>
    finish({ data: [{ name: '서울숲', address: '서울', source: 'kakao', lat: 1, lng: 2 }, null], error: null })
  )
  expect(result.current).toMatchObject({ stops: null, isLoading: false })
  await rerender({ day: '2027-01-03' })
  expect(result.current.stops?.map(({ name, lat }) => [name, lat])).toEqual([['서울숲', 1], ['우리집', undefined]])
})
