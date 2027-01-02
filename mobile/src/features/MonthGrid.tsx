import { StyleSheet, View } from 'react-native'
import { format } from 'date-fns'
import { ko } from 'date-fns/locale'
import { useCalendar } from '@/hooks/useCalendar'
import { type MonthItem } from '@/hooks/monthLayout'
import { doesScheduleOverlapDay } from '@/domain/schedule/utils/scheduleDate'
import { Button, IconButton, Txt } from '../ui/primitives'
import { borders, colors, MIN_TOUCH_TARGET, radius, space } from '../ui/theme'
import { Touchable } from '../ui/Touchable'
import { MonthBars, monthCellHeight } from './MonthBars'

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']
type Calendar = ReturnType<typeof useCalendar>

export function MonthNavigation({ calendar }: { calendar: Calendar }) {
  return (
    <View style={styles.navigation}>
      <Button
        small
        kind="soft"
        label="오늘"
        onPress={calendar.goToToday}
        style={styles.todayButton}
      />
      <IconButton
        icon="chevron_left"
        label={calendar.view === 'week' ? '이전 주' : '이전 달'}
        size={36}
        onPress={calendar.showPrevious}
        style={styles.arrow}
      />
      <IconButton
        icon="chevron_right"
        label={calendar.view === 'week' ? '다음 주' : '다음 달'}
        size={36}
        onPress={calendar.showNext}
        style={styles.arrow}
      />
    </View>
  )
}

interface MonthGridProps {
  calendar: Calendar
  /** Bars of the calendar screen. Without them the grid is a compact date picker. */
  items?: MonthItem[]
}

/** A grid of the visible days: whole weeks of a month, or one week. */
export function MonthGrid({ calendar, items }: MonthGridProps) {
  const { calendarDays } = calendar
  const weeks = Array.from({ length: calendarDays.length / 7 }, (_, i) =>
    calendarDays.slice(i * 7, i * 7 + 7)
  )

  return (
    <View style={!items && styles.picker}>
      <View style={styles.weekdays}>
        {WEEKDAYS.map((weekday, index) => (
          <Txt
            key={weekday}
            variant="labelSm"
            color={
              index === 0
                ? colors.onPrimaryTint
                : index === 6
                  ? colors.saturday
                  : colors.inkMuted
            }
            style={styles.weekday}
          >
            {weekday}
          </Txt>
        ))}
      </View>
      {weeks.map((week) => (
        <View key={week[0].toISOString()} style={[styles.week, items && styles.ruled]}>
          {week.map((day) => (
            <DayCell
              key={day.toISOString()}
              day={day}
              inPeriod={calendar.isInPeriod(day)}
              selected={calendar.isSelected(day)}
              today={calendar.isToday(day)}
              items={items?.filter((item) => doesScheduleOverlapDay(item, day))}
              onPress={() => calendar.setSelectedDate(day)}
            />
          ))}
          {items && <MonthBars week={week} items={items} />}
        </View>
      ))}
    </View>
  )
}

interface DayCellProps {
  day: Date
  inPeriod: boolean
  selected: boolean
  today: boolean
  /** What is on the day. Undefined in the date picker. */
  items?: MonthItem[]
  onPress: () => void
}

function DayCell({ day, inPeriod, selected, today, items, onPress }: DayCellProps) {
  // On the calendar, today fills the number and selection outlines the whole cell.
  const isPicker = !items
  const filled = isPicker ? selected : today
  const weekday = day.getDay()
  const color = filled
    ? colors.onPrimary
    : !inPeriod
      ? colors.inkMuted
      : today
        ? colors.primary
        : weekday === 0
          ? colors.onPrimaryTint
          : weekday === 6
            ? colors.saturday
            : colors.ink
  const number = (
    <View
      style={[
        styles.dayCircle,
        !isPicker && styles.smallCircle,
        today && !filled && styles.today,
        filled && styles.filled,
        !inPeriod && styles.outOfPeriod,
      ]}
    >
      <Txt
        variant={filled || today ? 'labelMd' : 'bodySm'}
        color={color}
        tabular
        maxFontSizeMultiplier={1.2}
      >
        {format(day, 'd')}
      </Txt>
    </View>
  )
  const cellStyle = [styles.cell, !isPicker && { height: monthCellHeight }]

  if (!inPeriod) return <View style={cellStyle}>{number}</View>

  const anniversaries = items?.filter((item) => item.tone === 'ANNIVERSARY') ?? []
  const label = [
    format(day, 'M월 d일 EEEE', { locale: ko }),
    today && '오늘',
    ...anniversaries.map((item) => item.title),
    (items?.length ?? 0) > anniversaries.length && '일정 있음',
  ]

  return (
    <View style={cellStyle}>
      <Touchable
        accessibilityRole="button"
        accessibilityLabel={label.filter(Boolean).join(', ')}
        accessibilityState={{ selected }}
        onPress={onPress}
        style={[styles.dayPressable, !isPicker && styles.outline, !isPicker && selected && styles.outlined]}
      >
        {number}
      </Touchable>
    </View>
  )
}

const styles = StyleSheet.create({
  navigation: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  todayButton: { borderRadius: radius.full },
  arrow: { backgroundColor: colors.track, borderRadius: radius.full },
  picker: { gap: space.xs },
  weekdays: { flexDirection: 'row', paddingBottom: space.xs },
  weekday: { flex: 1, textAlign: 'center' },
  // Rows of equal columns: percentage widths can round up and push Saturday to the next line.
  week: { flexDirection: 'row' },
  ruled: { borderTopWidth: borders.hairline, borderTopColor: colors.hairline },
  cell: { flex: 1, minHeight: MIN_TOUCH_TARGET, alignItems: 'center' },
  dayPressable: { flex: 1, width: '100%', minHeight: MIN_TOUCH_TARGET, alignItems: 'center', paddingTop: 2 },
  outline: { borderWidth: borders.ring, borderColor: 'transparent', borderRadius: radius.sm, paddingTop: 0 },
  outlined: { borderColor: colors.outline },
  dayCircle: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
  },
  smallCircle: { width: 24, height: 24 },
  outOfPeriod: { opacity: 0.4 },
  today: { borderWidth: borders.ring, borderColor: colors.primary },
  filled: { backgroundColor: colors.primary, borderColor: colors.primary },
})
