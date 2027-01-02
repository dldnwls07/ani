import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { PLACE_SEARCH_DELAY_MS } from '@/hooks/usePlaceSearch'
import { placeSearchUseCase } from '@/infrastructure/di/usecases'
import { PlaceSearchView } from '../src/features/PlaceSearchView'
import { openLink } from '../src/ui/openLink'

jest.mock('@/infrastructure/di/usecases', () => ({
  placeSearchUseCase: { search: jest.fn() },
}))
jest.mock('../src/ui/openLink', () => ({ openLink: jest.fn() }))
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}))

const search = jest.mocked(placeSearchUseCase.search)
const onSelect = jest.fn()
const type = async (text: string) => {
  await fireEvent.changeText(screen.getByLabelText('장소 이름'), text)
  await act(async () => jest.advanceTimersByTimeAsync(PLACE_SEARCH_DELAY_MS))
}

beforeEach(async () => {
  jest.useFakeTimers()
  search.mockReset()
  onSelect.mockReset()
  jest.mocked(openLink).mockReset()
  await render(<PlaceSearchView initialValue="" onSelect={onSelect} />)
})
afterEach(() => jest.useRealTimers())

it('searches after a pause, selects a place, and opens only safe map links', async () => {
  search.mockResolvedValue({
    data: [
      {
        name: '어니언 성수',
        address: '서울 성동구',
        source: 'kakao',
        mapUrl: 'https://place.map.kakao.com/1',
      },
      {
        name: '위험한 링크',
        address: '서울 중구',
        source: 'naver',
        mapUrl: 'javascript:alert(1)',
      },
    ],
    error: null,
  })
  await type('  어니언  ')

  expect(search).toHaveBeenCalledWith('어니언')
  await fireEvent.press(screen.getByRole('button', { name: '어니언 성수 지도에서 보기' }))
  expect(openLink).toHaveBeenCalledWith('https://place.map.kakao.com/1')
  expect(screen.queryByRole('button', { name: '위험한 링크 지도에서 보기' })).toBeNull()

  await fireEvent.press(screen.getByRole('button', { name: '어니언 성수, 서울 성동구, 선택' }))
  expect(onSelect).toHaveBeenCalledWith('어니언 성수')
})

it('shows empty and error states, retries, and keeps direct entry working immediately', async () => {
  search.mockResolvedValueOnce({ data: [], error: null })
  await type('없는곳')
  expect(screen.getByText('찾은 장소가 없어요')).toBeOnTheScreen()

  search.mockResolvedValueOnce({ data: null, error: '연결이 끊겼습니다.' })
  await type('우리집')
  expect(screen.getByText('연결이 끊겼습니다.')).toBeOnTheScreen()
  expect(screen.queryByText('찾은 장소가 없어요')).toBeNull()

  await fireEvent.press(screen.getByRole('button', { name: '우리집 그대로 쓰기' }))
  expect(onSelect).toHaveBeenCalledWith('우리집')

  search.mockResolvedValueOnce({
    data: [{ name: '우리집식당', address: '서울 강남구', source: 'kakao' }],
    error: null,
  })
  await fireEvent.press(screen.getByRole('button', { name: '다시 시도' }))
  await act(async () => jest.advanceTimersByTimeAsync(PLACE_SEARCH_DELAY_MS))
  expect(screen.getByRole('button', { name: '우리집식당, 서울 강남구, 선택' })).toBeOnTheScreen()
})

it('drops a late answer for an earlier query', async () => {
  let resolveOld = (_value: unknown) => {}
  search.mockReturnValueOnce(new Promise((resolve) => (resolveOld = resolve as never)))
  search.mockResolvedValueOnce({
    data: [{ name: '성수동 카페', address: '서울 성동구', source: 'kakao' }],
    error: null,
  })
  await type('성')
  await type('성수')
  await act(async () =>
    resolveOld({ data: [{ name: '성북동', address: '서울 성북구', source: 'kakao' }], error: null })
  )
  expect(screen.queryByText('성북동')).toBeNull()
  expect(screen.getByText('성수동 카페')).toBeOnTheScreen()
})
