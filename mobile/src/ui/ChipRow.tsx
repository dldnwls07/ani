import { ComponentProps } from 'react'
import { ScrollView, StyleSheet } from 'react-native'
import { space } from './theme'
import { CHIP_TOUCH_SLOP } from './primitives'

/** Chips that scroll sideways, out to the edges of a container padded by `space.xl`. */
export function ChipRow(props: Omit<ComponentProps<typeof ScrollView>, 'horizontal' | 'style'>) {
  return (
    <ScrollView
      {...props}
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.row}
      contentContainerStyle={styles.content}
    />
  )
}

const styles = StyleSheet.create({
  // A scroll view ignores touches outside itself, so the chips' hit slop has to fit inside.
  row: { flexGrow: 0, marginHorizontal: -space.xl, marginVertical: -CHIP_TOUCH_SLOP },
  content: { gap: space.sm, paddingHorizontal: space.xl, paddingVertical: CHIP_TOUCH_SLOP },
})
