import { ReactNode, useEffect, useState } from 'react'
import {
  ActivityIndicator,
  Platform,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  TextProps,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native'
import { Icon, IconName } from './Icon'
import { colors, hitSlopFor, MIN_TOUCH_TARGET, radius, shadows, space, typography } from './theme'
import { Touchable } from './Touchable'

interface TxtProps extends TextProps {
  variant?: keyof typeof typography
  color?: string
  /** Fixed-width digits, for times, dates and counters. */
  tabular?: boolean
}

export function Txt({
  variant = 'bodyMd',
  color = colors.ink,
  tabular,
  style,
  ...props
}: TxtProps) {
  return (
    <Text
      {...props}
      style={[typography[variant], { color }, tabular && styles.tabular, style]}
    />
  )
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>
}

const BUTTON_COLORS = {
  primary: { background: colors.primary, text: colors.onPrimary, border: colors.primary },
  charcoal: { background: colors.charcoal, text: colors.onCharcoal, border: colors.charcoal },
  soft: { background: colors.track, text: colors.ink, border: 'transparent' },
  outline: { background: colors.card, text: colors.ink, border: colors.hairline },
} as const

interface ButtonProps {
  label: string
  onPress: () => void
  kind?: keyof typeof BUTTON_COLORS
  /** Compact header actions such as "추가". */
  small?: boolean
  icon?: IconName
  loading?: boolean
  disabled?: boolean
  style?: StyleProp<ViewStyle>
}

export function Button({
  label,
  onPress,
  kind = 'primary',
  small,
  icon,
  loading,
  disabled,
  style,
}: ButtonProps) {
  const palette = BUTTON_COLORS[kind]
  return (
    <Touchable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      busy={loading}
      hitSlop={small ? hitSlopFor(48, 34) : undefined}
      onPress={onPress}
      style={[
        styles.button,
        small && styles.buttonSmall,
        { backgroundColor: palette.background, borderColor: palette.border },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={palette.text} />
      ) : (
        <>
          {icon && <Icon name={icon} size={14} color={palette.text} />}
          <Txt variant={small ? 'labelSm' : 'labelLg'} color={palette.text}>
            {label}
          </Txt>
        </>
      )}
    </Touchable>
  )
}

interface IconButtonProps {
  icon: IconName
  label: string
  onPress: () => void
  size?: number
  iconSize?: number
  color?: string
  disabled?: boolean
  style?: StyleProp<ViewStyle>
}

export function IconButton({
  icon,
  label,
  onPress,
  size = 32,
  iconSize = 15,
  color = colors.ink,
  disabled,
  style,
}: IconButtonProps) {
  return (
    <Touchable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      // Keeps the touch target at 48dp/pt while the drawn button stays at the design size.
      hitSlop={hitSlopFor(size)}
      onPress={onPress}
      style={[styles.iconButton, { width: size, height: size }, style]}
    >
      <Icon name={icon} size={iconSize} color={color} />
    </Touchable>
  )
}

const CHIP_HEIGHT = 36
/** Invisible touch area above and below a chip or a segment. */
export const CHIP_TOUCH_SLOP = (MIN_TOUCH_TARGET - CHIP_HEIGHT) / 2

const CHIP_COLORS = {
  tint: { background: colors.primaryTint, text: colors.onPrimaryTint, border: colors.primary },
  charcoal: { background: colors.charcoal, text: colors.onCharcoal, border: colors.charcoal },
  track: { background: colors.track, text: colors.inkSoft, border: colors.hairline },
  card: { background: colors.card, text: colors.inkSoft, border: colors.hairline },
} as const

interface ChipProps {
  label: string
  kind: keyof typeof CHIP_COLORS
  onPress: () => void
  selected?: boolean
  icon?: IconName
  disabled?: boolean
  loading?: boolean
  textVariant?: 'labelMd' | 'labelSm'
  style?: StyleProp<ViewStyle>
}

export function Chip({
  label,
  kind,
  onPress,
  selected,
  icon,
  disabled,
  loading,
  textVariant = 'labelMd',
  style,
}: ChipProps) {
  const palette = CHIP_COLORS[kind]
  return (
    <Touchable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      disabled={disabled}
      busy={loading}
      hitSlop={{ top: CHIP_TOUCH_SLOP, bottom: CHIP_TOUCH_SLOP }}
      onPress={onPress}
      style={[
        styles.chip,
        { backgroundColor: palette.background, borderColor: palette.border },
        style,
      ]}
    >
      {loading ? (
        // The size of the icon it replaces, so the label does not move.
        <View style={styles.chipSpinner}>
          <ActivityIndicator size="small" color={palette.text} style={styles.chipSpinnerMark} />
        </View>
      ) : (
        icon && <Icon name={icon} size={14} color={palette.text} />
      )}
      <Txt variant={textVariant} color={palette.text}>
        {label}
      </Txt>
    </Touchable>
  )
}

export function Badge({
  label,
  background = colors.track,
  color = colors.inkSoft,
  icon,
  style,
}: {
  label: string
  background?: string
  color?: string
  icon?: IconName
  style?: StyleProp<ViewStyle>
}) {
  return (
    <View style={[styles.badge, { backgroundColor: background }, style]}>
      {icon && <Icon name={icon} size={14} color={color} />}
      <Txt variant="labelSm" color={color} tabular>
        {label}
      </Txt>
    </View>
  )
}

interface FieldProps extends TextInputProps {
  label: string
  icon?: IconName
  inputStyle?: StyleProp<TextStyle>
  /**
   * Extra space kept below while typing. iOS floats its saved-password suggestion there, up to
   * 51pt under the field, and it would take the taps meant for the control it covers.
   */
  suggestionRoom?: number
}

export function Field({
  label,
  icon,
  inputStyle,
  suggestionRoom = 0,
  // Only fields that ask for it get a suggestion; iOS guesses for the others.
  autoComplete = 'off',
  onFocus,
  onBlur,
  ...input
}: FieldProps) {
  const [isFocused, setIsFocused] = useState(false)
  const room = Platform.OS === 'ios' && isFocused ? suggestionRoom : 0
  return (
    <View style={[styles.field, { marginBottom: room }]}>
      <Txt variant="labelMd">{label}</Txt>
      <View>
        {icon && (
          <View style={styles.fieldIcon} pointerEvents="none">
            <Icon name={icon} size={15} color={colors.inkSoft} />
          </View>
        )}
        <TextInput
          accessibilityLabel={label}
          placeholderTextColor={colors.inkMuted}
          selectionColor={colors.primary}
          {...input}
          autoComplete={autoComplete}
          onFocus={(event) => {
            setIsFocused(true)
            onFocus?.(event)
          }}
          onBlur={(event) => {
            setIsFocused(false)
            onBlur?.(event)
          }}
          style={[styles.input, icon && styles.inputWithIcon, inputStyle]}
        />
      </View>
    </View>
  )
}

export function Notice({
  message,
  tone = 'error',
  onDismiss,
  onRetry,
}: {
  message: string | null
  tone?: 'error' | 'success'
  onDismiss?: () => void
  onRetry?: () => void
}) {
  if (!message) return null
  const isError = tone === 'error'
  const color = isError ? colors.onPrimaryTint : colors.onSuccessTint
  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[
        styles.notice,
        { backgroundColor: isError ? colors.primaryTint : colors.successTint },
      ]}
    >
      <Icon name={isError ? 'error' : 'check'} size={16} color={color} />
      <Txt variant="bodySm" color={color} style={styles.flex}>
        {message}
      </Txt>
      {onRetry && <Button small kind="outline" label="다시 시도" onPress={onRetry} />}
      {onDismiss && (
        <IconButton icon="close" label="알림 닫기" size={24} color={color} onPress={onDismiss} />
      )}
    </View>
  )
}

/** Stays empty at first: most loads finish before a spinner would be worth a flash. */
export function LoadingRow({ label }: { label: string }) {
  const [isShown, setIsShown] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setIsShown(true), 300)
    return () => clearTimeout(timer)
  }, [])
  return (
    <View accessibilityLiveRegion="polite" style={styles.loadingRow}>
      {isShown && (
        <>
          <ActivityIndicator size="small" color={colors.inkSoft} />
          <Txt variant="bodySm" color={colors.inkSoft}>
            {label}
          </Txt>
        </>
      )}
    </View>
  )
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: T; label: string }[]
  /** Null while nothing has been chosen. */
  value: T | null
  onChange: (value: T) => void
  label: string
}) {
  return (
    <View accessibilityRole="tablist" accessibilityLabel={label} style={styles.segmented}>
      {options.map((option) => {
        const selected = option.value === value
        return (
          <Touchable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            hitSlop={{ top: CHIP_TOUCH_SLOP, bottom: CHIP_TOUCH_SLOP }}
            onPress={() => onChange(option.value)}
            style={[styles.segment, selected && styles.segmentSelected]}
          >
            <Txt variant="labelMd" color={selected ? colors.ink : colors.inkSoft}>
              {option.label}
            </Txt>
          </Touchable>
        )
      })}
    </View>
  )
}

export function SwitchRow({
  label,
  value,
  onToggle,
}: {
  label: string
  value: boolean
  onToggle: () => void
}) {
  return (
    <Touchable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value }}
      onPress={onToggle}
      style={styles.switchRow}
    >
      <Txt variant="labelMd">{label}</Txt>
      <View style={[styles.track, value && styles.trackOn]}>
        <View style={[styles.thumb, value && styles.thumbOn]} />
      </View>
    </Touchable>
  )
}

const styles = StyleSheet.create({
  switchRow: {
    minHeight: MIN_TOUCH_TARGET,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.lg,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: radius.md,
  },
  track: {
    width: 44,
    height: 24,
    padding: 1,
    backgroundColor: colors.track,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: radius.full,
  },
  trackOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  thumb: {
    width: 20,
    height: 20,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: radius.full,
  },
  thumbOn: { transform: [{ translateX: 20 }] },
  flex: { flex: 1 },
  tabular: { fontVariant: ['tabular-nums'] },
  loadingRow: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
  },
  chipSpinner: { width: 14, height: 14, alignItems: 'center', justifyContent: 'center' },
  chipSpinnerMark: { transform: [{ scale: 0.7 }] },
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: space.xl,
    gap: space.md,
    ...shadows.card,
  },
  button: {
    minHeight: MIN_TOUCH_TARGET,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    paddingVertical: space.md,
    paddingHorizontal: space.lg,
    borderWidth: 1,
    borderRadius: radius.md,
  },
  buttonSmall: {
    minHeight: 34,
    gap: space.xs,
    paddingVertical: 6,
    paddingHorizontal: space.md,
  },
  iconButton: { alignItems: 'center', justifyContent: 'center', borderRadius: radius.md },
  chip: {
    minHeight: CHIP_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
    borderWidth: 1,
    borderRadius: radius.full,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: space.xs,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.full,
  },
  field: { gap: 6 },
  fieldIcon: { position: 'absolute', left: 12, top: 0, bottom: 0, zIndex: 1, justifyContent: 'center' },
  input: {
    ...typography.bodyMd,
    // A line height on TextInput shifts the text off-centre on iOS.
    lineHeight: undefined,
    minHeight: MIN_TOUCH_TARGET,
    color: colors.ink,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: radius.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
  },
  inputWithIcon: { paddingLeft: 40 },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radius.md,
  },
  segmented: {
    flexDirection: 'row',
    gap: space.xs,
    padding: space.xs,
    backgroundColor: colors.track,
    borderRadius: radius.md,
  },
  segment: {
    flex: 1,
    minHeight: CHIP_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: space.sm,
    borderWidth: 1,
    borderColor: 'transparent',
    borderRadius: radius.sm,
  },
  segmentSelected: {
    backgroundColor: colors.card,
    borderColor: 'transparent',
    ...shadows.segment,
  },
})
