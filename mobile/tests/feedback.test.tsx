import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { StyleSheet } from 'react-native'
import { showToast, TOAST_DURATION_MS } from '@/hooks/useToast'
import { Button, Chip, Field, IconButton, LoadingRow, Notice, Segmented, SwitchRow } from '../src/ui/primitives'
import { Toast } from '../src/ui/Toast'
import { motion } from '../src/ui/theme'

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}))

const noop = () => {}
const control = (name: string) => screen.getByRole(/^(button|switch|tab)$/, { name })
const styleOf = (label: string) => StyleSheet.flatten(control(label).props.style)
const pressIn = (label: string) =>
  fireEvent(control(label), 'responderGrant', {
    persist: noop,
    nativeEvent: { pageX: 0, pageY: 0, timestamp: 0 },
    currentTarget: { measure: noop },
  })

const CONTROLS = [
  ['Button', '저장', <Button key="b" label="저장" onPress={noop} />],
  ['IconButton', '닫기', <IconButton key="i" icon="close" label="닫기" onPress={noop} />],
  ['Chip', '카페', <Chip key="c" label="카페" kind="track" onPress={noop} />],
  ['SwitchRow', '종일', <SwitchRow key="s" label="종일" value={false} onToggle={noop} />],
  [
    'Segmented',
    '주',
    <Segmented
      key="g"
      label="보기"
      options={[{ value: 'w', label: '주' }]}
      value={null}
      onChange={noop}
    />,
  ],
] as const

describe('press feedback', () => {
  beforeEach(() => jest.useFakeTimers())
  afterEach(() => jest.useRealTimers())

  it.each(CONTROLS)('%s changes while it is held', async (_name, label, element) => {
    await render(element)
    expect(styleOf(label).opacity).toBeUndefined()
    await pressIn(label)
    await act(async () => jest.advanceTimersByTime(200))
    expect(styleOf(label)).toMatchObject({
      opacity: motion.pressOpacity,
      transform: [{ scale: motion.pressScale }],
    })
  })
})

describe('disabled and loading', () => {
  it('fades a disabled button and ignores taps', async () => {
    const onPress = jest.fn()
    await render(<Button label="저장" disabled onPress={onPress} />)
    await fireEvent.press(control('저장'))
    expect(onPress).not.toHaveBeenCalled()
    expect(styleOf('저장').opacity).toBe(motion.disabledOpacity)
  })

  it('keeps a working button at full strength, marks it busy and ignores taps', async () => {
    const onPress = jest.fn()
    await render(<Button label="저장" loading disabled onPress={onPress} />)
    await fireEvent.press(control('저장'))
    expect(onPress).not.toHaveBeenCalled()
    expect(styleOf('저장').opacity).toBeUndefined()
    expect(control('저장')).toBeBusy()
  })

  it('shows the loading text only when loading takes a while', async () => {
    jest.useFakeTimers()
    await render(<LoadingRow label="불러오고 있어요" />)
    expect(screen.queryByText('불러오고 있어요')).toBeNull()
    await act(async () => jest.advanceTimersByTime(300))
    expect(screen.getByText('불러오고 있어요')).toBeTruthy()
    jest.useRealTimers()
  })
})

describe('iOS suggestions', () => {
  it('moves the next control out of the way while a credential field is in use', async () => {
    await render(
      <Field label="비밀번호" testID="password" autoComplete="current-password" suggestionRoom={44} />
    )
    const room = () => StyleSheet.flatten(screen.root?.props.style).marginBottom
    const input = screen.getByTestId('password')
    expect(input.props.autoComplete).toBe('current-password')
    expect(room()).toBe(0)
    await fireEvent(input, 'focus')
    expect(room()).toBe(44)
    await fireEvent(input, 'blur')
    expect(room()).toBe(0)
  })

  it('offers none in an ordinary field', async () => {
    await render(<Field label="제목" testID="title" />)
    expect(screen.getByTestId('title').props.autoComplete).toBe('off')
  })
})

describe('results', () => {
  it('offers a retry next to an error', async () => {
    const onRetry = jest.fn()
    await render(<Notice message="불러오지 못했어요" onRetry={onRetry} />)
    await fireEvent.press(control('다시 시도'))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  it('confirms a finished action and goes away by itself', async () => {
    jest.useFakeTimers()
    await render(<Toast />)
    await act(async () => showToast('일정을 저장했어요'))
    expect(screen.getByText('일정을 저장했어요')).toBeTruthy()
    await act(async () => jest.advanceTimersByTime(TOAST_DURATION_MS))
    expect(screen.queryByText('일정을 저장했어요')).toBeNull()
    jest.useRealTimers()
  })
})
