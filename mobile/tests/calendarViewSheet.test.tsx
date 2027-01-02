import { fireEvent, render, screen } from '@testing-library/react-native'
import { CalendarViewSheet } from '../src/features/CalendarViewSheet'

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}))

it('marks the current view, then applies another one and closes', async () => {
  const onSelect = jest.fn()
  const onClose = jest.fn()
  await render(<CalendarViewSheet visible value="week" onSelect={onSelect} onClose={onClose} />)

  const options = screen.getAllByRole('radio')
  expect(options.map((option) => option.props.accessibilityLabel)).toEqual([
    '월, 한 달 전체',
    '주, 일주일',
    '목록, 날짜별 일정',
  ])
  expect(options.map((option) => option.props.accessibilityState.checked)).toEqual([false, true, false])

  await fireEvent.press(options[2])
  expect(onSelect).toHaveBeenCalledWith('agenda')
  expect(onClose).toHaveBeenCalledTimes(1)
})
