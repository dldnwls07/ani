import { StyleSheet, View } from 'react-native'
import type { ScheduleColor } from '@/domain/schedule/entities/Schedule'
import { radius, scheduleColors } from '../ui/theme'

/** Goes in front of a title, inside its text, so that it wraps and is cut off with it. */
export function ColorDot({ color }: { color: ScheduleColor | null | undefined }) {
  if (!color) return null
  return (
    <>
      <View style={[styles.dot, { backgroundColor: scheduleColors[color] }]} />{' '}
    </>
  )
}

const styles = StyleSheet.create({
  // It stands on the line of the text, so this lifts it to the middle of the letters.
  dot: { width: 7, height: 7, borderRadius: radius.full, transform: [{ translateY: -1 }] },
})
