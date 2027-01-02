import { act, fireEvent, render, screen } from '@testing-library/react-native'
import type { Schedule } from '@/domain/schedule/entities/Schedule'
import { useAuthStore } from '@/hooks/useAuthStore'
import { useCoupleStore } from '@/hooks/useCoupleStore'
import { SEARCH_DELAY_MS } from '@/hooks/useScheduleSearch'
import { scheduleUseCase } from '@/infrastructure/di/usecases'
import { ScheduleSearchSheet } from '../src/features/ScheduleSearchSheet'

jest.mock('@/infrastructure/di/usecases', () => ({
  scheduleUseCase: { searchSchedules: jest.fn() },
}))
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}))

const search = jest.mocked(scheduleUseCase.searchSchedules)
const schedule = (title: string, day: Date, extra: Partial<Schedule> = {}): Schedule => ({
  id: title,
  title,
  startDatetime: day.toISOString(),
  endDatetime: new Date(day.getTime() + 3_600_000).toISOString(),
  isAllDay: false,
  coupleId: 'couple',
  creatorId: 'me',
  scheduleType: 'SHARED',
  createdAt: '',
  updatedAt: '',
  ...extra,
})
const dinner = schedule('저녁', new Date(2027, 0, 5, 19), { color: 'BLUE', locationData: { name: '연남동' } })
const trip = schedule('저녁 여행', new Date(2026, 5, 1, 9))

const onSelect = jest.fn()
const type = async (text: string) => {
  await fireEvent.changeText(screen.getByLabelText('제목, 장소, 메모'), text)
  await act(async () => jest.advanceTimersByTimeAsync(SEARCH_DELAY_MS))
}

beforeEach(async () => {
  jest.useFakeTimers()
  search.mockReset()
  useAuthStore.setState({ user: { id: 'me' } as never })
  useCoupleStore.setState({ couple: { id: 'couple' } as never })
  await render(<ScheduleSearchSheet visible onClose={jest.fn()} onSelect={onSelect} />)
})
afterEach(() => jest.useRealTimers())

it('shows what was found, apart from what is over, and goes to the chosen one', async () => {
  search.mockResolvedValue({ data: { upcoming: [dinner], past: [trip] }, error: null })
  await type(' 저녁 ')

  expect(search).toHaveBeenCalledWith('couple', '저녁')
  expect(screen.getByRole('header', { name: '지난 일정' })).toBeOnTheScreen()
  await fireEvent.press(
    screen.getByRole('button', { name: '저녁, 파랑 표시, 나, 2027년 1월 5일 (화) · 19:00 – 20:00, 연남동' })
  )
  expect(onSelect).toHaveBeenCalledWith(dinner)

  await type('')
  expect(screen.queryByText(/저녁/)).toBeNull()
})

it('says when nothing was found, and when it could not look', async () => {
  search.mockResolvedValue({ data: { upcoming: [], past: [] }, error: null })
  await type('없음')
  expect(screen.getByText('찾은 일정이 없어요')).toBeOnTheScreen()

  search.mockResolvedValue({ data: null, error: '연결이 끊겼습니다.' })
  await type('없')
  expect(screen.getByText(/연결이 끊겼습니다/)).toBeOnTheScreen()
  expect(screen.queryByText('찾은 일정이 없어요')).toBeNull()
})

it('drops a late answer to an earlier word', async () => {
  let answer = (_value: unknown) => {}
  search.mockReturnValueOnce(new Promise((resolve) => (answer = resolve as never)))
  search.mockResolvedValue({ data: { upcoming: [dinner], past: [] }, error: null })
  await type('저')
  await type('저녁')
  await act(async () => answer({ data: { upcoming: [trip], past: [] }, error: null }))
  expect(screen.queryByText(/저녁 여행/)).toBeNull()
})
