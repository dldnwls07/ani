import { Text } from 'react-native'
import { fireEvent, render, screen } from '@testing-library/react-native'
import { useScheduleForm } from '@/hooks/useScheduleForm'
import { ScheduleSheet } from '../src/features/ScheduleSheet'

jest.mock('@/infrastructure/di/usecases', () => ({ scheduleUseCase: {}, anniversaryUseCase: {} }))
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
