import { render, screen } from '@testing-library/react-native'
import { AccessibilityInfo, Animated, Insets, PixelRatio, Platform, StyleSheet } from 'react-native'
import { Button, Chip, Field, IconButton, Segmented, SwitchRow, Txt } from '../src/ui/primitives'
import { isDismissDrag, Sheet } from '../src/ui/Sheet'
import { colors, MIN_TOUCH_TARGET, ownerMeta, scheduleColors, typography } from '../src/ui/theme'

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}))

const noop = () => {}

/** WCAG 2 contrast ratio of two #RRGGBB colors. */
function contrast(first: string, second: string): number {
  const luminance = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((start) => {
      const channel = parseInt(hex.slice(start, start + 2), 16) / 255
      return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const [light, dark] = [luminance(first), luminance(second)].sort((a, b) => b - a)
  return (light + 0.05) / (dark + 0.05)
}

describe('text contrast', () => {
  it.each([
    ['ink', 'surface'],
    ['inkSoft', 'surface'],
    ['inkSoft', 'track'],
    ['inkMuted', 'surface'],
    ['inkMuted', 'card'],
    ['primary', 'card'],
    ['onPrimary', 'primary'],
    ['onPrimaryTint', 'primaryTint'],
    ['onPrimaryTint', 'surface'],
    ['onSuccessTint', 'successTint'],
    ['onWarningTint', 'warningTint'],
    ['onCharcoal', 'charcoal'],
    ['saturday', 'card'],
  ] as const)('%s on %s is at least 4.5:1', (text, background) => {
    expect(contrast(colors[text], colors[background])).toBeGreaterThanOrEqual(4.5)
  })

  it.each(Object.entries(scheduleColors))('shows a %s mark on every bar and a check on it', (_name, mark) => {
    expect(contrast(colors.onPrimary, mark)).toBeGreaterThanOrEqual(4.5)
    for (const { tint } of Object.values(ownerMeta)) expect(contrast(mark, tint)).toBeGreaterThanOrEqual(3)
  })

  it('writes placeholders in a readable color', async () => {
    await render(<Field label="이메일" placeholder="jihoon@example.com" />)
    expect(screen.getByLabelText('이메일').props.placeholderTextColor).toBe(colors.inkMuted)
  })
})

describe('text size', () => {
  it.each(Object.entries(typography))('%s is at least 12', (_name, { fontSize }) => {
    expect(fontSize).toBeGreaterThanOrEqual(12)
  })
})

describe('touch targets', () => {
  it.each([
    ['Button', '저장', <Button key="b" label="저장" onPress={noop} />],
    ['small Button', '추가', <Button key="s" small label="추가" onPress={noop} />],
    ['IconButton', '닫기', <IconButton key="i" icon="close" label="닫기" onPress={noop} />],
    ['Chip', '카페', <Chip key="c" label="카페" kind="track" onPress={noop} />],
    ['SwitchRow', '종일', <SwitchRow key="w" label="종일" value={false} onToggle={noop} />],
    [
      'Segmented',
      '주',
      <Segmented key="g" label="보기" options={[{ value: 'w', label: '주' }]} value={null} onChange={noop} />,
    ],
  ])('%s is at least 48 high', async (_name, label, element) => {
    await render(element)
    const { style, hitSlop } = screen.getByRole(/^(button|switch|tab)$/, { name: label }).props
    const { minHeight, height } = StyleSheet.flatten(style)
    const { top = 0, bottom = 0 } = (hitSlop ?? {}) as Insets
    expect((height ?? minHeight) + top + bottom).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET)
  })
})

describe('pulling a sheet down', () => {
  it.each([
    ['a long pull', 160, 0, true],
    ['a quick flick', 30, 1.2, true],
    ['a short pull', 60, 0.2, false],
    ['a tap that shakes', 2, 2, false],
  ])('%s', (_name, distance, velocity, closes) => {
    expect(isDismissDrag(distance, velocity)).toBe(closes)
  })
})

describe('opening a sheet', () => {
  it.each([
    ['slides up', false, 48],
    ['stays in place when the system asks for less motion', true, 0],
  ])('%s', async (_name, isReduced, startsAt) => {
    jest.useFakeTimers()
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(isReduced)
    const setValue = jest.spyOn(Animated.Value.prototype, 'setValue')
    const sheet = (visible: boolean) => (
      <Sheet visible={visible} onClose={noop} title="필터">
        {null}
      </Sheet>
    )
    const { rerender, unmount } = await render(sheet(false))
    await rerender(sheet(true))
    expect(setValue).toHaveBeenCalledWith(startsAt)
    await unmount()
    jest.restoreAllMocks()
    jest.useRealTimers()
  })
})

describe('capped text on Android', () => {
  it.each([
    [1.5, 16 / 1.5],
    [1, 16],
  ])('keeps the line in proportion at a font scale of %s', async (scale, lineHeight) => {
    jest.replaceProperty(Platform, 'OS', 'android')
    jest.spyOn(PixelRatio, 'getFontScale').mockReturnValue(scale)
    await render(
      <Txt variant="labelSm" maxFontSizeMultiplier={1}>
        막대
      </Txt>
    )
    expect(StyleSheet.flatten(screen.getByText('막대').props.style).lineHeight).toBeCloseTo(lineHeight)
  })
})
