import { StyleSheet, View, type DimensionValue } from 'react-native'
import { differenceInMinutes, isSameDay } from 'date-fns'
import { formatMinutes } from '@/domain/course/utils/freeTime'
import {
  getMinuteOfDay,
  getMovedStart,
  MOVE_STEP_MINUTES,
  toDrawnMinutes,
  type TimetableBlock,
} from '@/domain/schedule/utils/timetable'
import {
  ATTENDEE_LABELS,
  getColorLabel,
  getScheduleOwner,
  getScheduleTimeLabel,
} from '@/hooks/scheduleLabels'
import { Txt } from '../ui/primitives'
import { borders, ownerMeta, radius, shadows } from '../ui/theme'
import { Touchable } from '../ui/Touchable'
import { ColorDot } from './ColorDot'
import { useBlockDrag } from './useBlockDrag'

export const HOUR_HEIGHT = 56
/** A block needs this much room for a second line. */
const TWO_LINES_MINUTES = 45

export const toOffset = (minutes: number) => (minutes / 60) * HOUR_HEIGHT
const percent = (fraction: number): DimensionValue => `${fraction * 100}%`

/** The same move as a drag, for screen readers. */
const MOVES: Record<string, { label: string; delta: number }> = {
  earlier: { label: `${MOVE_STEP_MINUTES}분 앞으로`, delta: -MOVE_STEP_MINUTES },
  later: { label: `${MOVE_STEP_MINUTES}분 뒤로`, delta: MOVE_STEP_MINUTES },
}
const MOVE_ACTIONS = Object.entries(MOVES).map(([name, { label }]) => ({ name, label }))

interface TimetableBlockViewProps {
  block: TimetableBlock
  day: Date
  userId: string | undefined
  showsTime: boolean
  onPress: () => void
  /** Missing while nothing can be moved. */
  onMove?: (startMinute: number) => void
  onDragChange: (isDragging: boolean) => void
}

/** One schedule on the timetable. A tap opens it, and a long press lifts it to another time. */
export function TimetableBlockView(props: TimetableBlockViewProps) {
  const { block, day, userId, showsTime, onPress, onMove, onDragChange } = props
  const { schedule, minutes, left, width } = block
  const owner = getScheduleOwner(schedule, userId)
  const { tint, dot, text } = ownerMeta[owner]
  const time = getScheduleTimeLabel(schedule, day)

  const startsAt = new Date(schedule.startDatetime)
  const start = getMinuteOfDay(startsAt)
  // What is left of a schedule from the day before has no start to move here.
  const moveTo = isSameDay(startsAt, day) && !schedule.isExternal ? onMove : undefined
  const drop = (next: number) => {
    if (next !== start) moveTo?.(next)
  }
  const { movedStart, panHandlers, lift, release } = useBlockDrag({
    // Until the finger has moved a step the block stays where it is, also between two steps.
    toStart: (distance) => {
      const delta = (distance / HOUR_HEIGHT) * 60
      return Math.abs(delta) < MOVE_STEP_MINUTES / 2 ? start : getMovedStart(start, delta)
    },
    onDrop: drop,
    onDragChange,
  })
  const isLifted = movedStart !== null
  const drawn = isLifted
    ? toDrawnMinutes({
        start: movedStart,
        end: movedStart + differenceInMinutes(new Date(schedule.endDatetime), startsAt),
      })
    : minutes
  const length = drawn.end - drawn.start

  return (
    <View
      {...panHandlers}
      style={[
        styles.slot,
        {
          top: toOffset(drawn.start),
          height: toOffset(length),
          left: percent(left),
          width: percent(width),
        },
        isLifted && styles.lifted,
      ]}
    >
      <Touchable
        accessibilityRole="button"
        accessibilityLabel={[
          schedule.title,
          getColorLabel(schedule),
          time,
          ATTENDEE_LABELS[owner],
          schedule.locationData?.name,
        ]
          .filter(Boolean)
          .join(', ')}
        accessibilityActions={moveTo && MOVE_ACTIONS}
        onAccessibilityAction={({ nativeEvent }) => {
          const action = MOVES[nativeEvent.actionName]
          if (action) drop(getMovedStart(start, action.delta))
        }}
        onPress={onPress}
        // Always there: without it a long press would open the schedule.
        onLongPress={() => {
          if (moveTo) lift()
        }}
        onPressOut={release}
        style={[styles.block, { backgroundColor: tint, borderLeftColor: dot }]}
      >
        {isLifted && (
          <Txt variant="labelSmStrong" color={text} numberOfLines={1} tabular maxFontSizeMultiplier={1.2}>
            {formatMinutes(movedStart)}
          </Txt>
        )}
        <Txt
          variant="labelSmStrong"
          color={text}
          numberOfLines={length < TWO_LINES_MINUTES ? 1 : showsTime ? 2 : undefined}
          maxFontSizeMultiplier={1.2}
        >
          <ColorDot color={schedule.color} />
          {schedule.title}
        </Txt>
        {showsTime && !isLifted && length >= TWO_LINES_MINUTES && (
          <Txt variant="labelSm" color={text} numberOfLines={1} tabular maxFontSizeMultiplier={1.2}>
            {time}
          </Txt>
        )}
      </Touchable>
    </View>
  )
}

const styles = StyleSheet.create({
  slot: { position: 'absolute', padding: 1 },
  lifted: { zIndex: 1, ...shadows.floating },
  block: {
    flex: 1,
    paddingLeft: 4,
    paddingRight: 2,
    paddingTop: 2,
    borderLeftWidth: borders.ribbon,
    borderRadius: radius.xs,
    overflow: 'hidden',
  },
})
