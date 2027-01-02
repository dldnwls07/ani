import { ActivityIndicator, StyleProp, StyleSheet, View, ViewStyle } from 'react-native'
import { Icon, IconName } from '../Icon'
import { colors, COMPACT_HEIGHT, MIN_TOUCH_TARGET, radius, shadows, space } from '../theme'
import { Touchable } from '../Touchable'
import { Txt } from './Txt'

/** Invisible touch area above and below a chip or a segment. */
export const CHIP_TOUCH_SLOP = (MIN_TOUCH_TARGET - COMPACT_HEIGHT) / 2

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

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: readonly { value: T; label: string }[]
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

const styles = StyleSheet.create({
  chipSpinner: { width: 14, height: 14, alignItems: 'center', justifyContent: 'center' },
  chipSpinnerMark: { transform: [{ scale: 0.7 }] },
  chip: {
    minHeight: COMPACT_HEIGHT,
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
  segmented: {
    flexDirection: 'row',
    gap: space.xs,
    padding: space.xs,
    backgroundColor: colors.track,
    borderRadius: radius.md,
  },
  segment: {
    flex: 1,
    minHeight: COMPACT_HEIGHT,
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
