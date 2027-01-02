import { act, fireEvent, render, renderHook, screen } from '@testing-library/react-native'
import { addDays } from 'date-fns'
import type { Schedule } from '@/domain/schedule/entities/Schedule'
import { toMonthItems } from '@/hooks/monthLayout'
import { useCalendar } from '@/hooks/useCalendar'
import { Timetable } from '../src/features/Timetable'

const NOW = new Date(2027, 0, 5, 9, 20)
const TODAY = new Date(2027, 0, 5)

const schedule = (title: string, from: Date, to: Date, extra: Partial<Schedule> = {}): Schedule => ({
  id: title,
  title,
  startDatetime: from.toISOString(),
  endDatetime: to.toISOString(),
  isAllDay: false,
  coupleId: 'couple',
  creatorId: 'me',
  attendee: 'CREATOR',
  scheduleType: 'SHARED',
  createdAt: '',
  updatedAt: '',
  ...extra,
})
const lunch = schedule('점심', new Date(2027, 0, 5, 12), new Date(2027, 0, 5, 14), {
  locationData: { name: '연남동' },
})
const trip = schedule('여행', TODAY, addDays(TODAY, 2), { isAllDay: true })

const handlers = { onOpen: jest.fn(), onAdd: jest.fn(), onSelectDay: jest.fn(), onMove: jest.fn() }
const show = (days: Date[], schedules: Schedule[], isComplete = true) =>
  render(
    <Timetable
      days={days}
      schedules={schedules}
      items={toMonthItems(schedules, days, () => [], 'me')}
      isComplete={isComplete}
      userId="me"
      selectedDate={TODAY}
      {...handlers}
    />
  )

beforeEach(() => jest.useFakeTimers({ now: NOW }))
afterEach(() => jest.useRealTimers())

it('opens schedules from the hours and from the whole-day row', async () => {
  await show([TODAY], [lunch, trip])

  await fireEvent.press(screen.getByRole('button', { name: '점심, 12:00 – 14:00, 나, 연남동' }))
  expect(handlers.onOpen).toHaveBeenLastCalledWith(lunch)
  await fireEvent.press(screen.getByRole('button', { name: '여행, 종일' }))
  expect(handlers.onOpen).toHaveBeenLastCalledWith(trip)
})

it('adds a schedule at the tapped hour', async () => {
  await show([TODAY], [])
  await fireEvent.press(screen.getByTestId('hour-15', { includeHiddenElements: true }))
  expect(handlers.onAdd).toHaveBeenCalledWith(new Date(2027, 0, 5, 15))
})

it('moves a schedule by a quarter for screen readers, but not one that began the day before', async () => {
  const night = schedule('야간', new Date(2027, 0, 4, 22), new Date(2027, 0, 5, 2))
  await show([TODAY], [lunch, night])

  const block = screen.getByRole('button', { name: /^점심/ })
  expect(block.props.accessibilityActions.map(({ label }: { label: string }) => label)).toEqual([
    '15분 앞으로',
    '15분 뒤로',
  ])
  await fireEvent(block, 'accessibilityAction', { nativeEvent: { actionName: 'earlier' } })
  expect(handlers.onMove).toHaveBeenCalledWith(lunch, 11 * 60 + 45)
  expect(screen.getByRole('button', { name: /^야간/ }).props.accessibilityActions).toBeUndefined()
})

it('puts a schedule back that was lifted but not moved', async () => {
  await show([TODAY], [lunch])
  const block = screen.getByRole('button', { name: /^점심/ })
  await fireEvent(block, 'longPress')
  // The lifted block names the time it would start at.
  expect(screen.getAllByText('12:00', { includeHiddenElements: true })).toHaveLength(2)
  await fireEvent(block, 'pressOut')
  expect(screen.getAllByText('12:00', { includeHiddenElements: true })).toHaveLength(1)
  expect(handlers.onMove).not.toHaveBeenCalled()
})

it('shows when both are free, from now on', async () => {
  await show([TODAY], [lunch])
  expect(screen.getByLabelText('함께 비는 시간, 11:00부터 12:00까지')).toBeTruthy()
  expect(screen.getByLabelText('함께 비는 시간, 14:00부터 22:00까지')).toBeTruthy()

  await act(async () => {
    jest.setSystemTime(new Date(2027, 0, 5, 15))
    jest.advanceTimersByTime(60_000)
  })
  expect(screen.queryByLabelText(/11:00부터/)).toBeNull()
  expect(screen.getByLabelText('함께 비는 시간, 15:01부터 22:00까지')).toBeTruthy()
})

it('says nothing about free time on a day that is over', async () => {
  await show([addDays(TODAY, -1)], [])
  expect(screen.queryByLabelText(/함께 비는 시간/)).toBeNull()
  expect(screen.queryByTestId('now')).toBeNull()
})

it('says nothing about free time before the schedules are known', async () => {
  await show([TODAY], [], false)
  expect(screen.queryByLabelText(/함께 비는 시간/)).toBeNull()
})

it('goes from the week to one of its days', async () => {
  const days = Array.from({ length: 7 }, (_, i) => new Date(2027, 0, 3 + i))
  await show(days, [lunch])
  expect(screen.getAllByTestId('now')).toHaveLength(1)
  await fireEvent.press(screen.getByRole('button', { name: '1월 7일 목요일, 하루 보기' }))
  expect(handlers.onSelectDay).toHaveBeenCalledWith(new Date(2027, 0, 7))
})

it('steps by a day and keeps the week loaded in the day view', async () => {
  const { result } = await renderHook(() => useCalendar())
  await act(async () => result.current.setView('day'))
  const loaded = result.current.visibleRange
  expect(loaded).toEqual({ start: new Date(2027, 0, 3), end: new Date(2027, 0, 10) })

  await act(async () => result.current.showNext())
  expect(result.current.calendarDays).toEqual([new Date(2027, 0, 6)])
  expect(result.current.visibleRange).toEqual(loaded)
})
