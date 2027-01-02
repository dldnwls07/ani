import { act, render, screen } from '@testing-library/react-native'
import { useHolidayStore } from '@/hooks/useHolidays'
import { DayNumber } from '../src/features/MonthGrid'
import { colors } from '../src/ui/theme'

it('turns a day red as soon as the server publishes it', async () => {
  await render(<DayNumber day={new Date(2027, 2, 12)} filled={false} today={false} isSmall={false} />)
  expect(screen.getByText('12')).not.toHaveStyle({ color: colors.onPrimaryTint })
  await act(async () => useHolidayStore.setState({ published: { 2027: { '2027-03-12': '임시공휴일' } } }))
  expect(screen.getByText('12')).toHaveStyle({ color: colors.onPrimaryTint })
})
