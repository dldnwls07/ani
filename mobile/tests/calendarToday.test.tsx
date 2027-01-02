import { act, renderHook } from '@testing-library/react-native'
import { formatLocalDate } from '@/domain/shared/localDate'
import { useCalendar } from '@/hooks/useCalendar'

const JAN_2 = new Date(2027, 0, 2, 22)
const JAN_3 = new Date(2027, 0, 3, 8)

beforeEach(() => jest.useFakeTimers({ now: JAN_2 }))
afterEach(() => jest.useRealTimers())

it.each([
  ['moves from the previous today to the new one', null, '2027-01-03'],
  ['keeps a day the user picked', new Date(2027, 0, 20), '2027-01-20'],
])('%s', async (_name, picked, expected) => {
  const { result } = await renderHook(() => useCalendar())
  if (picked) await act(async () => result.current.setSelectedDate(picked))

  jest.setSystemTime(JAN_3)
  await act(async () => result.current.followToday())
  expect(formatLocalDate(result.current.selectedDate)).toBe(expected)
})
