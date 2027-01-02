import { ActivityIndicator, StyleProp, StyleSheet, ViewStyle } from 'react-native'
import { Icon, IconName } from '../Icon'
import { colors, COMPACT_HEIGHT, hitSlopFor, MIN_TOUCH_TARGET, radius, space } from '../theme'
import { Touchable } from '../Touchable'
import { Txt } from './Txt'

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
      hitSlop={small ? hitSlopFor(MIN_TOUCH_TARGET, COMPACT_HEIGHT) : undefined}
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

const styles = StyleSheet.create({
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
    minHeight: COMPACT_HEIGHT,
    gap: space.xs,
    paddingVertical: 6,
    paddingHorizontal: space.md,
  },
  iconButton: { alignItems: 'center', justifyContent: 'center', borderRadius: radius.md },
})
