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
    '월',
    '주',
    '일',
    '목록',
  ])
  expect(options.map((option) => option.props.accessibilityState.checked)).toEqual([false, true, false, false])

  await fireEvent.press(options[3])
  expect(onSelect).toHaveBeenCalledWith('agenda')
  expect(onClose).toHaveBeenCalledTimes(1)
})

it('selects an attendee filter when provided', async () => {
  const onSelectAttendeeFilter = jest.fn()
  const onClose = jest.fn()
  await render(
    <CalendarViewSheet
      visible
      value="month"
      onSelect={jest.fn()}
      attendeeFilter="ALL"
      onSelectAttendeeFilter={onSelectAttendeeFilter}
      onClose={onClose}
    />
  )

  await fireEvent.press(screen.getByRole('button', { name: '함께' }))
  expect(onSelectAttendeeFilter).toHaveBeenCalledWith('BOTH')
  expect(onClose).toHaveBeenCalledTimes(1)
})
