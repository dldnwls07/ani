import { Text } from 'react-native'
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { PLACE_SEARCH_DELAY_MS } from '@/hooks/usePlaceSearch'
import { useScheduleForm } from '@/hooks/useScheduleForm'
import { placeSearchUseCase } from '@/infrastructure/di/usecases'
import { ScheduleSheet } from '../src/features/ScheduleSheet'

jest.mock('@/infrastructure/di/usecases', () => ({
  scheduleUseCase: {},
  anniversaryUseCase: {},
  placeSearchUseCase: { search: jest.fn() },
}))
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}))

const DAY = new Date(2027, 0, 5)

function Harness() {
  const form = useScheduleForm(DAY)
  return (
    <>
      <Text onPress={form.openAdd}>열기</Text>
      <ScheduleSheet form={form} day={DAY} onAnniversarySaved={jest.fn()} />
    </>
  )
}

it('asks only for the essentials and names what it folds away', async () => {
  await render(<Harness />)
  await fireEvent.press(screen.getByText('열기'))

  expect(screen.getByLabelText('장소')).toBeOnTheScreen()
  expect(screen.queryByLabelText('메모')).toBeNull()

  await fireEvent.press(screen.getByRole('button', { name: '반복 · 알림 · 나만 보기 · 색 · 메모' }))
  expect(screen.getByLabelText('메모')).toBeOnTheScreen()
  expect(screen.getByLabelText(/^반복/)).toBeOnTheScreen()
  expect(screen.getByRole('switch', { name: /나만 보기/ })).toBeOnTheScreen()

  const blue = () => screen.getByRole('button', { name: '파랑 표시' })
  await fireEvent.press(blue())
  expect(blue().props.accessibilityState).toMatchObject({ selected: true })
  await fireEvent.press(blue())
  expect(blue().props.accessibilityState).toMatchObject({ selected: false })
})

it('searches a place, clears it, and keeps the title when going back', async () => {
  jest.useFakeTimers()
  const search = jest.mocked(placeSearchUseCase.search)
  search.mockResolvedValue({
    data: [{ name: '어니언 성수', address: '서울 성동구', source: 'kakao' }],
    error: null,
  })
  try {
    await render(<Harness />)
    await fireEvent.press(screen.getByText('열기'))
    await fireEvent.changeText(screen.getByLabelText('일정 제목'), '저녁 약속')

    await fireEvent.press(screen.getByRole('button', { name: '장소' }))
    expect(screen.getByRole('header', { name: '장소 검색' })).toBeOnTheScreen()

    await fireEvent.changeText(screen.getByLabelText('장소 이름'), '어니언')
    await act(async () => jest.advanceTimersByTimeAsync(PLACE_SEARCH_DELAY_MS))
    await fireEvent.press(screen.getByRole('button', { name: '어니언 성수, 서울 성동구, 선택' }))

    expect(screen.getByRole('button', { name: '장소 어니언 성수' })).toBeOnTheScreen()
    expect(screen.getByLabelText('일정 제목').props.value).toBe('저녁 약속')

    await fireEvent.press(screen.getByRole('button', { name: '장소 비우기' }))
    expect(screen.getByRole('button', { name: '장소' })).toBeOnTheScreen()

    await fireEvent.press(screen.getByRole('button', { name: '장소' }))
    await fireEvent.press(screen.getByRole('button', { name: '돌아가기' }))
    expect(screen.getByRole('header', { name: '새로 추가' })).toBeOnTheScreen()
    expect(screen.getByLabelText('일정 제목').props.value).toBe('저녁 약속')
  } finally {
    jest.useRealTimers()
  }
})

it('picks 5-minute times, applies duration presets, and hides attendee choices for private schedules', async () => {
  await render(<Harness />)
  await fireEvent.press(screen.getByText('열기'))

  await fireEvent.press(screen.getByRole('button', { name: /^시작 시간/ }))
  await fireEvent.press(screen.getByRole('button', { name: '18시' }))
  await fireEvent.press(screen.getByRole('button', { name: '15분' }))
  expect(screen.getByRole('button', { name: '시작 시간 18:15' })).toBeOnTheScreen()

  await fireEvent.press(screen.getByRole('button', { name: '2시간' }))
  expect(screen.getByRole('button', { name: '종료 시간 20:15' })).toBeOnTheScreen()

  expect(screen.getByText('누구 일정')).toBeOnTheScreen()
  expect(screen.getByRole('tab', { name: '상대' })).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole('button', { name: '반복 · 알림 · 나만 보기 · 색 · 메모' }))
  await fireEvent.press(screen.getByRole('switch', { name: /나만 보기/ }))
  expect(screen.queryByText('누구 일정')).toBeNull()
  expect(screen.queryByRole('tab', { name: '상대' })).toBeNull()
})
