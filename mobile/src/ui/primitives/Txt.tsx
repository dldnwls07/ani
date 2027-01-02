import { PixelRatio, Platform, StyleSheet, Text, TextProps } from 'react-native'
import { colors, typography } from '../theme'

interface TxtProps extends TextProps {
  variant?: keyof typeof typography
  color?: string
  /** Fixed-width digits, for times, dates and counters. */
  tabular?: boolean
}

/** Android caps only the font size, so the line has to be capped here or the text sinks in its box. */
function capLineHeight(variant: keyof typeof typography, max: number | null | undefined) {
  const scale = PixelRatio.getFontScale()
  if (Platform.OS !== 'android' || !max || scale <= max) return null
  return { lineHeight: (typography[variant].lineHeight * max) / scale }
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
      style={[
        typography[variant],
        capLineHeight(variant, props.maxFontSizeMultiplier),
        { color },
        tabular && styles.tabular,
        style,
      ]}
    />
  )
}

const styles = StyleSheet.create({
  tabular: { fontVariant: ['tabular-nums'] },
})
