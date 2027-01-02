import { StyleSheet, View } from 'react-native'
import { addHours, startOfDay } from 'date-fns'
import { formatMinutes, type MinuteRange } from '@/domain/course/utils/freeTime'
import type { Schedule } from '@/domain/schedule/entities/Schedule'
import { getMinuteOfDay, layoutDay } from '@/domain/schedule/utils/timetable'
import { getScheduleKey } from '@/domain/schedule/utils/recurrence'
import { getScheduleOwner } from '@/hooks/scheduleLabels'
import { Icon } from '../ui/Icon'
import { Txt } from '../ui/primitives'
import { borders, colors, radius } from '../ui/theme'
import { Touchable } from '../ui/Touchable'
import { HOUR_HEIGHT, TimetableBlockView, toOffset } from './TimetableBlockView'

const HOURS = Array.from({ length: 24 }, (_, hour) => hour)
/** A scroll that starts on an empty hour should not light it up. */
const PRESS_DELAY_MS = 90

const SIDES = { ME: 'LEFT', PARTNER: 'RIGHT', BOTH: 'BOTH' } as const

interface TimetableColumnProps {
  day: Date
  schedules: readonly Schedule[]
  userId: string | undefined
  /** Gives each person one half of the column. Too narrow for that in a week. */
  isSplit: boolean
  /** Hours that are free for both. */
  free: readonly MinuteRange[]
  /** Set on today. */
  now: Date | null
  onOpen: (schedule: Schedule) => void
  onAdd: (start: Date) => void
  /** Missing while nothing can be moved. */
  onMove?: (schedule: Schedule, startMinute: number) => void
  onDragChange: (isDragging: boolean) => void
}

/** The 24 hours of one day. */
export function TimetableColumn(props: TimetableColumnProps) {
  const { day, schedules, userId, isSplit, free, now, onOpen, onAdd, onMove, onDragChange } = props
  const blocks = layoutDay(
    schedules,
    day,
    isSplit ? (schedule) => SIDES[getScheduleOwner(schedule, userId)] : undefined
  )
  return (
    <View style={styles.column}>
      {free.map(({ start, end }) => (
        <View
          key={start}
          accessible
          accessibilityLabel={`공유 일정이 비는 시간, ${formatMinutes(start)}부터 ${formatMinutes(end)}까지`}
          style={[styles.free, { top: toOffset(start), height: toOffset(end - start) }]}
        >
          <Txt variant="labelSm" color={colors.inkMuted}>
            공유 일정이 비는 시간
          </Txt>
        </View>
      ))}
      {/* Screen readers add a schedule with the button of the header instead of 24 empty hours. */}
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {HOURS.map((hour) => (
          <Touchable
            key={hour}
            testID={`hour-${hour}`}
            unstable_pressDelay={PRESS_DELAY_MS}
            onPress={() => onAdd(addHours(startOfDay(day), hour))}
            style={styles.hour}
          >
            {({ pressed }) =>
              pressed && (
                <View style={styles.ghost}>
                  <Icon name="add" size={16} color={colors.inkSoft} />
                </View>
              )
            }
          </Touchable>
        ))}
      </View>
      {blocks.map((block) => (
        <TimetableBlockView
          key={getScheduleKey(block.schedule)}
          block={block}
          day={day}
          userId={userId}
          showsTime={isSplit}
          onPress={() => onOpen(block.schedule)}
          onMove={onMove && ((start) => onMove(block.schedule, start))}
          onDragChange={onDragChange}
        />
      ))}
      {now && (
        <View
          testID="now"
          style={[styles.now, { top: toOffset(getMinuteOfDay(now)) }]}
        >
          <View style={styles.nowDot} />
        </View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  column: {
    flex: 1,
    height: HOUR_HEIGHT * 24,
    borderLeftWidth: borders.hairline,
    borderLeftColor: colors.hairline,
  },
  hour: {
    height: HOUR_HEIGHT,
    borderTopWidth: borders.hairline,
    borderTopColor: colors.hairline,
  },
  ghost: {
    flex: 1,
    margin: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.xs,
    backgroundColor: colors.track,
  },
  free: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    paddingTop: 2,
    backgroundColor: colors.surface,
  },
  now: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: borders.ring,
    backgroundColor: colors.primary,
    pointerEvents: 'none',
  },
  nowDot: {
    position: 'absolute',
    left: -4,
    top: -3,
    width: 8,
    height: 8,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
  },
})
