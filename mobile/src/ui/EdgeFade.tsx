import { useContext, useId } from 'react'
import { StyleSheet, View } from 'react-native'
import { Defs, LinearGradient, Rect, Stop, Svg } from 'react-native-svg'
import { SurfaceColor } from './surface'
import { space } from './theme'

/** Dissolves scrolling content into the surface at one side. Place inside the scroller's wrapper. */
export function EdgeFade({ side }: { side: 'start' | 'end' }) {
  const color = useContext(SurfaceColor)
  // Gradient ids are document-wide on the web, and `useId` colons break `url(#…)`.
  const id = `fade${useId().replace(/\W/g, '')}`
  const [from, to] = side === 'start' ? [1, 0] : [0, 1]
  return (
    <View
      testID={`chip-fade-${side}`}
      pointerEvents="none"
      aria-hidden
      style={[styles.edge, side === 'start' ? styles.start : styles.end]}
    >
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor={color} stopOpacity={from} />
            <Stop offset="1" stopColor={color} stopOpacity={to} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  )
}

const styles = StyleSheet.create({
  edge: { position: 'absolute', top: 0, bottom: 0, width: space.section },
  start: { left: 0 },
  end: { right: 0 },
})
