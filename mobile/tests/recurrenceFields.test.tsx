import { useState } from 'react'
import { fireEvent, render, screen } from '@testing-library/react-native'
import {
  formatRecurrenceRule,
  getSeriesStart,
  type RecurrenceRule,
} from '@/domain/schedule/utils/recurrence'
import { getDeviceTimeZone } from '@/domain/shared/timeZone'
import { RecurrenceFields } from '../src/features/RecurrenceFields'

const onRule = jest.fn()
const stored = () => formatRecurrenceRule(onRule.mock.lastCall?.[0])

// The second Saturday of January 2027.
function Harness({ startDate = new Date(2027, 0, 9) }: { startDate?: Date }) {
  const [rule, setRule] = useState<RecurrenceRule | null>(null)
  const change = (next: RecurrenceRule | null) => {
    onRule(next)
    setRule(next)
  }
  const start = getSeriesStart(startDate, getDeviceTimeZone())
  return <RecurrenceFields repeat={{ rule, setRule: change, start, startDate }} />
}

const press = (name: string | RegExp, role: 'button' | 'tab' = 'button') =>
  fireEvent.press(screen.getByRole(role, { name }))
const isChosen = (name: string) =>
  screen.getByRole('button', { name }).props.accessibilityState.selected

const choose = async (label: string) => {
  await press(/^반복 /)
  await press(label)
}

it('repeats on several weekdays, of which one always stays', async () => {
  await render(<Harness />)
  await choose('매주')
  expect(isChosen('토요일')).toBe(true)
  await press('토요일')
  expect(isChosen('토요일')).toBe(true)
  await press('월요일')
  await press('월요일')
  // It follows the schedule to another day again.
  expect(stored()).toBe('FREQ=WEEKLY')

  await press('월요일')
  await press('수요일')
  await press('토요일')
  expect(stored()).toBe('FREQ=WEEKLY;BYDAY=MO,WE')
  expect(screen.getByRole('button', { name: '반복 매주 월·수' })).toBeOnTheScreen()

  await choose('2주마다')
  expect(stored()).toBe('FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,WE')
  await choose('매일')
  expect(stored()).toBe('FREQ=DAILY')
})

it('repeats on the weekday of a month that the schedule starts on', async () => {
  const { rerender } = await render(<Harness />)
  await choose('매월')
  expect(stored()).toBe('FREQ=MONTHLY')
  await press('둘째 토요일')
  expect(stored()).toBe('FREQ=MONTHLY;BYDAY=2SA')
  await choose('매월')
  expect(stored()).toBe('FREQ=MONTHLY;BYDAY=2SA')

  await rerender(<Harness startDate={new Date(2027, 0, 29)} />)
  expect(screen.getByRole('button', { name: '반복 매월 마지막 금요일' })).toBeOnTheScreen()

  // In February the last Friday is the fourth one, so either can be meant.
  await rerender(<Harness startDate={new Date(2027, 1, 26)} />)
  await press('넷째 금요일')
  expect(stored()).toBe('FREQ=MONTHLY;BYDAY=4FR')
  await press('마지막 금요일')
  expect(stored()).toBe('FREQ=MONTHLY;BYDAY=-1FR')
})

it('ends never, on a day or after a number of times', async () => {
  await render(<Harness />)
  await choose('매일')
  await press('횟수', 'tab')
  expect(stored()).toBe('FREQ=DAILY;COUNT=10')
  await fireEvent.changeText(screen.getByDisplayValue('10'), '5')
  expect(stored()).toBe('FREQ=DAILY;COUNT=5')
  await press('날짜', 'tab')
  expect(stored()).toBe('FREQ=DAILY;UNTIL=20270409')
  await press('없음', 'tab')
  expect(stored()).toBe('FREQ=DAILY')
})
