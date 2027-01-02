import { StyleSheet, Text, TextProps } from 'react-native'
import { colors, typography } from '../theme'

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

const styles = StyleSheet.create({
  tabular: { fontVariant: ['tabular-nums'] },
})
