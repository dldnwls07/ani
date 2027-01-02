import { ComponentProps, useState } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { EdgeFade } from './EdgeFade'
import { space } from './theme'
import { CHIP_TOUCH_SLOP } from './primitives'

type Props = Omit<
  ComponentProps<typeof ScrollView>,
  'horizontal' | 'style' | 'onLayout' | 'onContentSizeChange' | 'onScroll'
>

/**
 * Chips that scroll sideways, out to the edges of a container padded by `space.xl`.
 * A side fades only while more chips are hidden past it.
 */
export function ChipRow(props: Props) {
  const [viewport, setViewport] = useState(0)
  const [content, setContent] = useState(0)
  const [offset, setOffset] = useState(0)

  const hidden = Math.max(0, content - viewport)
  // An elastic scroll view overshoots its ends, which hides nothing.
  const passed = Math.min(Math.max(offset, 0), hidden)
  const isMeasured = viewport > 0

  return (
    <View style={styles.row}>
      <ScrollView
        {...props}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.content}
        onLayout={(event) => setViewport(event.nativeEvent.layout.width)}
        onContentSizeChange={(width) => setContent(width)}
        onScroll={(event) => setOffset(event.nativeEvent.contentOffset.x)}
        scrollEventThrottle={16}
      />
      {/* A point of slack absorbs the fractional widths of high-density screens. */}
      {isMeasured && passed > 1 && <EdgeFade side="start" />}
      {isMeasured && hidden - passed > 1 && <EdgeFade side="end" />}
    </View>
  )
}

const styles = StyleSheet.create({
  // A scroll view ignores touches outside itself, so the chips' hit slop has to fit inside.
  row: { marginHorizontal: -space.xl, marginVertical: -CHIP_TOUCH_SLOP },
  content: { gap: space.sm, paddingHorizontal: space.xl, paddingVertical: CHIP_TOUCH_SLOP },
})
