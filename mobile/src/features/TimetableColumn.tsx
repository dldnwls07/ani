import { StyleSheet, View, type DimensionValue } from 'react-native'
import { addHours, startOfDay } from 'date-fns'
import { formatMinutes, type MinuteRange } from '@/domain/course/utils/freeTime'
import type { Schedule } from '@/domain/schedule/entities/Schedule'
import { getMinuteOfDay, layoutDay, type TimetableBlock } from '@/domain/schedule/utils/timetable'
import {
  ATTENDEE_LABELS,
  getScheduleKey,
  getScheduleOwner,
  getScheduleTimeLabel,
} from '@/hooks/scheduleLabels'
import { Icon } from '../ui/Icon'
import { Txt } from '../ui/primitives'
import { borders, colors, ownerMeta, radius } from '../ui/theme'
import { Touchable } from '../ui/Touchable'

export const HOUR_HEIGHT = 56
const HOURS = Array.from({ length: 24 }, (_, hour) => hour)
/** A block needs this much room for a second line. */
const TWO_LINES_MINUTES = 45
/** A scroll that starts on an empty hour should not light it up. */
const PRESS_DELAY_MS = 90

const SIDES = { ME: 'LEFT', PARTNER: 'RIGHT', BOTH: 'BOTH' } as const

const toOffset = (minutes: number) => (minutes / 60) * HOUR_HEIGHT
const percent = (fraction: number): DimensionValue => `${fraction * 100}%`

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
}

/** The 24 hours of one day. */
export function TimetableColumn(props: TimetableColumnProps) {
  const { day, schedules, userId, isSplit, free, now, onOpen, onAdd } = props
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
          accessibilityLabel={`함께 비는 시간, ${formatMinutes(start)}부터 ${formatMinutes(end)}까지`}
          style={[styles.free, { top: toOffset(start), height: toOffset(end - start) }]}
        >
          <Txt variant="labelSm" color={colors.inkMuted}>
            함께 비는 시간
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
        <Block
          key={getScheduleKey(block.schedule)}
          block={block}
          day={day}
          userId={userId}
          showsTime={isSplit}
          onPress={() => onOpen(block.schedule)}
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

interface BlockProps {
  block: TimetableBlock
  day: Date
  userId: string | undefined
  showsTime: boolean
  onPress: () => void
}

function Block({ block: { schedule, minutes, left, width }, day, userId, showsTime, onPress }: BlockProps) {
  const owner = getScheduleOwner(schedule, userId)
  const { tint, dot, text } = ownerMeta[owner]
  const length = minutes.end - minutes.start
  const time = getScheduleTimeLabel(schedule, day)
  const place = schedule.locationData?.name
  return (
    <View
      style={[
        styles.slot,
        { top: toOffset(minutes.start), height: toOffset(length), left: percent(left), width: percent(width) },
      ]}
    >
      <Touchable
        accessibilityRole="button"
        accessibilityLabel={[schedule.title, time, ATTENDEE_LABELS[owner], place].filter(Boolean).join(', ')}
        onPress={onPress}
        style={[styles.block, { backgroundColor: tint, borderLeftColor: dot }]}
      >
        <Txt
          variant="labelSmStrong"
          color={text}
          numberOfLines={length < TWO_LINES_MINUTES ? 1 : showsTime ? 2 : undefined}
          maxFontSizeMultiplier={1.2}
        >
          {schedule.title}
        </Txt>
        {showsTime && length >= TWO_LINES_MINUTES && (
          <Txt variant="labelSm" color={text} numberOfLines={1} tabular maxFontSizeMultiplier={1.2}>
            {time}
          </Txt>
        )}
      </Touchable>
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
  slot: { position: 'absolute', padding: 1 },
  block: {
    flex: 1,
    paddingLeft: 4,
    paddingRight: 2,
    paddingTop: 2,
    borderLeftWidth: borders.ribbon,
    borderRadius: radius.xs,
    overflow: 'hidden',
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
