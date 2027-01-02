import { Text } from 'react-native'
import type { ScheduleColor } from '@/domain/schedule/entities/Schedule'
import { scheduleColors } from '../ui/theme'

/**
 * Goes in front of a title, inside its text, so that it wraps and is cut off with it. It is a
 * letter because a view inside a text pushes the line down, out of the low bars of the month.
 */
export function ColorDot({ color }: { color: ScheduleColor | null | undefined }) {
  return color ? <Text style={{ color: scheduleColors[color], fontSize: 8 }}>● </Text> : null
}
