import { ReactNode } from 'react'
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native'
import { SurfaceColor } from '../surface'
import { colors, radius, shadows, space } from '../theme'

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <SurfaceColor value={colors.card}>
      <View style={[styles.card, style]}>{children}</View>
    </SurfaceColor>
  )
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: space.xl,
    gap: space.md,
    ...shadows.card,
  },
})
