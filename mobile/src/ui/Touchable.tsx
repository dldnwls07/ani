import { Pressable, PressableProps, StyleProp, StyleSheet, ViewStyle } from 'react-native'
import { motion } from './theme'

interface TouchableProps extends Omit<PressableProps, 'style' | 'disabled'> {
  disabled?: boolean
  /** Ignores taps without fading, for a control that shows its own progress. */
  busy?: boolean
  style?: StyleProp<ViewStyle>
}

/** The only way to make something tappable, so that every control answers a press the same way. */
export function Touchable({ disabled, busy, style, accessibilityState, ...props }: TouchableProps) {
  const blocked = Boolean(disabled || busy)
  return (
    <Pressable
      {...props}
      // Android otherwise fades the border, fill and label separately, so their overlaps show.
      needsOffscreenAlphaCompositing
      accessibilityState={{ ...accessibilityState, disabled: blocked, busy: Boolean(busy) }}
      disabled={blocked}
      style={({ pressed }) => [
        style,
        pressed && styles.pressed,
        disabled && !busy && styles.disabled,
      ]}
    />
  )
}

const styles = StyleSheet.create({
  pressed: { opacity: motion.pressOpacity, transform: [{ scale: motion.pressScale }] },
  disabled: { opacity: motion.disabledOpacity },
})
