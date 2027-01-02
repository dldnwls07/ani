import { useState } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { format, isSameDay } from 'date-fns'
import { ko } from 'date-fns/locale'
import { formatMinutes, getFreeRanges } from '@/domain/course/utils/freeTime'
import type { Schedule } from '@/domain/schedule/entities/Schedule'
import { getBusyMinutes, getMinuteOfDay, toWholeDays } from '@/domain/schedule/utils/timetable'
import { layoutWeek, type MonthItem } from '@/hooks/monthLayout'
import { ATTENDEE_LABELS, getColorLabel } from '@/hooks/scheduleLabels'
import { useHolidayName } from '@/hooks/useHolidays'
import { Txt } from '../ui/primitives'
import {
  borders,
  colors,
  MIN_TOUCH_TARGET,
  ownerMeta,
  radius,
  resolveScheduleTone,
  space,
} from '../ui/theme'
import { Touchable } from '../ui/Touchable'
import { BAR_TONES, columnWidth } from './MonthBars'
import { DayNumber, getDateColor } from './MonthGrid'
import { HOUR_HEIGHT } from './TimetableBlockView'
import { TimetableColumn } from './TimetableColumn'
import { useNow } from './useNow'

const LABELED_HOURS = Array.from({ length: 23 }, (_, index) => index + 1)
/** Hour labels are centered on their line, so the first one needs room above it. */
const LABEL_ROOM = 12
const ALL_DAY_HEIGHT = 28
const MAX_WEEK_LANES = 2
const DEFAULT_FIRST_HOUR = 8

interface TimetableProps {
  /** One day or a week. */
  days: readonly Date[]
  schedules: readonly Schedule[]
  /** Everything on the days, with anniversaries. What fills a day is listed above the hours. */
  items: readonly MonthItem[]
  /** False while loading and after a failure, when an empty hour means nothing. */
  isComplete: boolean
  userId: string | undefined
  /** Where the add button of the page puts a new schedule. */
  selectedDate: Date
  onOpen: (schedule: Schedule) => void
  onAdd: (start: Date) => void
  onSelectDay: (day: Date) => void
  /** Missing while nothing can be moved. */
  onMove?: (schedule: Schedule, startMinute: number) => void
}

export function Timetable(props: TimetableProps) {
  const { days, schedules, items, isComplete, userId, selectedDate, onOpen, onAdd, onSelectDay, onMove } = props
  const [isDragging, setIsDragging] = useState(false)
  const now = useNow()
  const isDay = days.length === 1
  const showsToday = days.some((day) => isSameDay(day, now))
  const [firstHour] = useState(() => (showsToday ? Math.max(0, now.getHours() - 1) : DEFAULT_FIRST_HOUR))

  const isUpcoming = showsToday || days[0] > now
  const free =
    isComplete && isDay && isUpcoming
      ? getFreeRanges(null, getBusyMinutes(schedules, days[0]), showsToday ? getMinuteOfDay(now) : 0)
      : []

  return (
    <View style={styles.table}>
      <View style={styles.head}>
        <View style={styles.gutter} />
        {isDay ? (
          <PersonHeads />
        ) : (
          days.map((day) => (
            <DayHead
              key={day.toISOString()}
              day={day}
              today={isSameDay(day, now)}
              selected={isSameDay(day, selectedDate)}
              onPress={() => onSelectDay(day)}
            />
          ))
        )}
      </View>
      <AllDayRow days={days} items={items} onOpen={onOpen} />
      <ScrollView
        testID="hours"
        style={styles.scroll}
        scrollEnabled={!isDragging}
        contentOffset={{ x: 0, y: Math.max(0, firstHour * HOUR_HEIGHT - LABEL_ROOM) }}
        contentContainerStyle={styles.hours}
      >
        <View style={styles.gutter} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {LABELED_HOURS.map((hour) => (
            <Txt
              key={hour}
              variant="labelSm"
              color={colors.inkMuted}
              tabular
              maxFontSizeMultiplier={1}
              style={[styles.hourLabel, { top: hour * HOUR_HEIGHT - 8 }]}
            >
              {formatMinutes(hour * 60)}
            </Txt>
          ))}
        </View>
        {days.map((day) => (
          <TimetableColumn
            key={day.toISOString()}
            day={day}
            schedules={schedules}
            userId={userId}
            isSplit={isDay}
            free={free}
            now={isSameDay(day, now) ? now : null}
            onOpen={onOpen}
            onAdd={onAdd}
            onMove={onMove}
            onDragChange={setIsDragging}
          />
        ))}
      </ScrollView>
    </View>
  )
}

/** Names the two halves of a day. */
function PersonHeads() {
  return (['ME', 'PARTNER'] as const).map((person) => (
    <View key={person} style={styles.person}>
      <View style={[styles.dot, { backgroundColor: ownerMeta[person].dot }]} />
      <Txt variant="labelMd" color={colors.inkSoft}>
        {ATTENDEE_LABELS[person]}
      </Txt>
    </View>
  ))
}

function DayHead({
  day,
  today,
  selected,
  onPress,
}: {
  day: Date
  today: boolean
  selected: boolean
  onPress: () => void
}) {
  const holidayName = useHolidayName(day)
  const label = [format(day, 'M월 d일 EEEE', { locale: ko }), holidayName, today && '오늘', '하루 보기']
  return (
    <Touchable
      accessibilityRole="button"
      accessibilityLabel={label.filter(Boolean).join(', ')}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.dayHead, selected && styles.selected]}
    >
      <Txt variant="labelSm" color={getDateColor(day, colors.inkMuted, Boolean(holidayName))} maxFontSizeMultiplier={1.2}>
        {format(day, 'EEEEE', { locale: ko })}
      </Txt>
      <DayNumber day={day} filled={today} today={today} isSmall />
    </Touchable>
  )
}

/** What takes up whole days, as bars that run across them. */
function AllDayRow({ days, items, onOpen }: Pick<TimetableProps, 'days' | 'items' | 'onOpen'>) {
  const wholeDays = items.flatMap((item) => toWholeDays(item) ?? [])
  const maxLanes = days.length === 1 ? Infinity : MAX_WEEK_LANES
  const { segments, hidden } = layoutWeek(days, wholeDays, maxLanes)
  if (segments.length === 0) return null

  const lanes = Math.max(...segments.map(({ lane }) => lane + 1))
  const hasHidden = hidden.some((count) => count > 0)
  return (
    <View style={styles.allDay}>
      <View style={styles.gutter}>
        <Txt variant="labelSm" color={colors.inkMuted} maxFontSizeMultiplier={1} style={styles.allDayLabel}>
          종일
        </Txt>
      </View>
      <View style={{ flex: 1, height: (lanes + (hasHidden ? 1 : 0)) * ALL_DAY_HEIGHT }}>
        {segments.map(({ item, from, to, lane }) => {
          const { schedule } = item
          const { tint, text } =
            item.tone === 'ANNIVERSARY'
              ? BAR_TONES.ANNIVERSARY
              : resolveScheduleTone(schedule?.color, item.tone)
          const bar = [styles.allDayBar, { backgroundColor: tint }]
          const title = (
            <Txt variant="labelSm" color={text} numberOfLines={1} maxFontSizeMultiplier={1.2}>
              {item.title}
            </Txt>
          )
          return (
            <View
              key={item.key}
              style={[
                styles.allDaySlot,
                {
                  top: lane * ALL_DAY_HEIGHT,
                  left: columnWidth(from, days.length),
                  width: columnWidth(to - from + 1, days.length),
                },
              ]}
            >
              {schedule ? (
                <Touchable
                  accessibilityRole="button"
                  accessibilityLabel={[item.title, getColorLabel(schedule), '종일'].filter(Boolean).join(', ')}
                  onPress={() => onOpen(schedule)}
                  style={bar}
                >
                  {title}
                </Touchable>
              ) : (
                <View style={bar}>{title}</View>
              )}
            </View>
          )
        })}
        {hidden.map((count, column) =>
          count > 0 ? (
            <Txt
              key={days[column].toISOString()}
              variant="labelSm"
              color={colors.inkMuted}
              maxFontSizeMultiplier={1}
              style={[
                styles.more,
                { left: columnWidth(column, days.length), width: columnWidth(1, days.length) },
              ]}
            >
              +{count}
            </Txt>
          ) : null
        )}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  table: {
    flex: 1,
    // Edge to edge like the month grid: cancels the screen's side padding.
    marginHorizontal: -space.xl,
    paddingRight: space.xs,
    backgroundColor: colors.card,
    overflow: 'hidden',
  },
  head: {
    flexDirection: 'row',
    borderBottomWidth: borders.hairline,
    borderBottomColor: colors.hairline,
  },
  gutter: { width: 44 },
  person: {
    flex: 1,
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xs,
  },
  dot: { width: 8, height: 8, borderRadius: radius.full },
  dayHead: {
    flex: 1,
    minHeight: MIN_TOUCH_TARGET,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingVertical: space.xs,
    borderWidth: borders.ring,
    borderColor: 'transparent',
    borderRadius: radius.sm,
  },
  selected: { borderColor: colors.outline },
  scroll: { flex: 1 },
  hours: { flexDirection: 'row', paddingBottom: space.section },
  hourLabel: { position: 'absolute', right: space.xs },
  allDay: {
    flexDirection: 'row',
    paddingVertical: 2,
    borderBottomWidth: borders.hairline,
    borderBottomColor: colors.hairline,
  },
  allDayLabel: { textAlign: 'right', paddingRight: space.xs, lineHeight: ALL_DAY_HEIGHT },
  allDaySlot: { position: 'absolute', height: ALL_DAY_HEIGHT, padding: 1 },
  allDayBar: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: space.xs,
    borderRadius: radius.xs / 2,
  },
  more: { position: 'absolute', bottom: 0, textAlign: 'center', lineHeight: ALL_DAY_HEIGHT },
})
