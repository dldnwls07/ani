import { AppState, type AppStateStatus, Platform } from 'react-native'
import { DateTimePickerAndroid } from '@react-native-community/datetimepicker'
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react-native'
import { useSecondsLeft } from '../src/features/useSecondsLeft'
import { DatePickerField } from '../src/ui/DatePickerField'

jest.mock('@react-native-community/datetimepicker', () => ({
  __esModule: true,
  default: () => null,
  DateTimePickerAndroid: {
    open: jest.fn(),
    dismiss: jest.fn(),
  },
}))

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}))

const ORIGINAL_OS = Platform.OS
const setPlatform = (os: typeof Platform.OS) => {
  Object.defineProperty(Platform, 'OS', { value: os, configurable: true })
}

afterEach(() => {
  setPlatform(ORIGINAL_OS)
  jest.useRealTimers()
})

it('opens the Android date dialog once and does not reopen it when the parent rerenders', async () => {
  setPlatform('android')
  const onChange = jest.fn()
  const maxDate = new Date(2027, 0, 3, 23, 59, 59, 999)

  const { rerender } = await render(
    <DatePickerField
      label="처음 만난 날"
      value="2026-01-01"
      maximumDate={maxDate}
      onChange={onChange}
    />
  )

  await fireEvent.press(screen.getByRole('button', { name: '처음 만난 날' }))
  expect(DateTimePickerAndroid.open).toHaveBeenCalledTimes(1)

  // Simulates a 1-second countdown rerendering the screen with a new callback/date.
  await rerender(
    <DatePickerField
      label="처음 만난 날"
      value="2026-01-01"
      maximumDate={new Date(2027, 0, 3, 23, 59, 59, 999)}
      onChange={jest.fn()}
    />
  )
  await rerender(
    <DatePickerField
      label="처음 만난 날"
      value="2026-01-01"
      maximumDate={new Date(2027, 0, 3, 23, 59, 59, 999)}
      onChange={onChange}
    />
  )
  expect(DateTimePickerAndroid.open).toHaveBeenCalledTimes(1)

  const openParams = jest.mocked(DateTimePickerAndroid.open).mock.calls[0][0]
  openParams.onChange?.(
    { type: 'set', nativeEvent: { timestamp: new Date(2026, 0, 2).getTime(), utcOffset: 0 } },
    new Date(2026, 0, 2)
  )
  expect(onChange).toHaveBeenCalledWith('2026-01-02')
})

it('updates immediately when returning from background after expiry', async () => {
  const start = new Date('2027-01-03T12:00:00Z')
  jest.useFakeTimers({ now: start })

  let listener: ((state: AppStateStatus) => void) | undefined
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, handler) => {
    listener = handler
    return { remove: jest.fn() } as never
  })

  const until = new Date('2027-01-03T12:05:00Z')
  const { result } = await renderHook(() => useSecondsLeft(until))
  expect(result.current).toBe(300)

  jest.setSystemTime(new Date('2027-01-03T12:05:30Z'))
  await act(async () => {
    listener?.('active')
  })
  expect(result.current).toBe(0)
})

it('drops to 0 when until changes to an already-past date', async () => {
  const start = new Date('2027-01-03T12:00:00Z')
  jest.useFakeTimers({ now: start })

  const { result, rerender } = await renderHook(
    ({ until }: { until: Date }) => useSecondsLeft(until),
    { initialProps: { until: new Date('2027-01-03T12:05:00Z') } }
  )
  expect(result.current).toBe(300)

  await rerender({ until: new Date('2027-01-03T11:59:00Z') })
  await act(async () => {
    jest.advanceTimersByTime(0)
  })
  expect(result.current).toBe(0)
})
