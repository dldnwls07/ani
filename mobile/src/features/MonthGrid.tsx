import { Pressable, StyleSheet, View } from 'react-native'
import { format } from 'date-fns'
import { ko } from 'date-fns/locale'
import { useCalendar } from '@/hooks/useCalendar'
import { Button, IconButton, Txt } from '../ui/primitives'
import { colors, radius, space } from '../ui/theme'

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']
type Calendar = ReturnType<typeof useCalendar>

export function MonthNavigation({ calendar }: { calendar: Calendar }) {
  return (
    <View style={styles.navigation}>
      <Button small kind="outline" label="오늘" onPress={calendar.goToToday} />
      <IconButton
        icon="chevron_left"
        label={calendar.view === 'week' ? '이전 주' : '이전 달'}
        onPress={calendar.showPrevious}
        style={styles.arrow}
      />
      <IconButton
        icon="chevron_right"
        label={calendar.view === 'week' ? '다음 주' : '다음 달'}
        onPress={calendar.showNext}
        style={styles.arrow}
      />
    </View>
  )
}

interface MonthGridProps {
  calendar: Calendar
  anniversariesOn?: (day: Date) => string[]
  /** Dot colours of the day's schedules, one per person. */
  scheduleColorsOn?: (day: Date) => string[]
}

/** A grid of the visible days: whole weeks of a month, or one week. */
export function MonthGrid({ calendar, anniversariesOn, scheduleColorsOn }: MonthGridProps) {
  const { calendarDays } = calendar
  const weeks = Array.from({ length: calendarDays.length / 7 }, (_, i) =>
    calendarDays.slice(i * 7, i * 7 + 7)
  )

  return (
    <View style={styles.month}>
      <View style={styles.weekdays}>
        {WEEKDAYS.map((weekday, index) => (
          <Txt
            key={weekday}
            variant="labelSm"
            color={index === 0 ? colors.onPrimaryTint : colors.inkSoft}
            style={styles.weekday}
          >
            {weekday}
          </Txt>
        ))}
      </View>
      {weeks.map((week) => (
        <View key={week[0].toISOString()} style={styles.week}>
          {week.map((day) => (
            <DayCell
              key={day.toISOString()}
              day={day}
              inPeriod={calendar.isInPeriod(day)}
              selected={calendar.isSelected(day)}
              today={calendar.isToday(day)}
              anniversary={anniversariesOn?.(day).join(', ') ?? ''}
              scheduleColors={scheduleColorsOn?.(day) ?? []}
              onPress={() => calendar.setSelectedDate(day)}
            />
          ))}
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
  anniversary: string
  scheduleColors: string[]
  onPress: () => void
}

function DayCell({
  day,
  inPeriod,
  selected,
  today,
  anniversary,
  scheduleColors,
  onPress,
}: DayCellProps) {
  if (!inPeriod) {
    return (
      <View style={styles.cell}>
        <Txt variant="bodySm" color={colors.outline} tabular>
          {format(day, 'd')}
        </Txt>
      </View>
    )
  }

  const color = selected
    ? colors.onPrimary
    : anniversary
      ? colors.onWarningTint
      : day.getDay() === 0
        ? colors.onPrimaryTint
        : colors.ink
  const label = [
    format(day, 'M월 d일 EEEE', { locale: ko }),
    today && '오늘',
    anniversary,
    scheduleColors.length > 0 && '일정 있음',
  ]

  return (
    <View style={styles.cell}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label.filter(Boolean).join(', ')}
        accessibilityState={{ selected }}
        onPress={onPress}
        style={({ pressed }) => [
          styles.day,
          today && styles.today,
          anniversary !== '' && styles.anniversary,
          selected && styles.selected,
          pressed && styles.pressed,
        ]}
      >
        <Txt variant={selected || anniversary ? 'labelMd' : 'bodySm'} color={color} tabular>
          {format(day, 'd')}
        </Txt>
        <View style={styles.dots}>
          {anniversary !== '' && (
            <View style={[styles.dot, styles.anniversaryDot, selected && styles.selectedDot]} />
          )}
          {scheduleColors.map((dotColor) => (
            <View
              key={dotColor}
              style={[styles.dot, { backgroundColor: dotColor }, selected && styles.selectedDot]}
            />
          ))}
        </View>
      </Pressable>
    </View>
  )
}

const styles = StyleSheet.create({
  navigation: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  arrow: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.hairline },
  month: { gap: space.xs },
  weekdays: { flexDirection: 'row', paddingBottom: space.sm },
  weekday: { flex: 1, textAlign: 'center' },
  // Rows of equal columns: percentage widths can round up and push Saturday to the next line.
  week: { flexDirection: 'row' },
  cell: { flex: 1, height: 40, alignItems: 'center', justifyContent: 'center' },
  day: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
  },
  today: { borderWidth: 1, borderColor: colors.outline },
  anniversary: { backgroundColor: colors.warningTint },
  selected: { backgroundColor: colors.primary, borderWidth: 0 },
  pressed: { opacity: 0.7 },
  dots: { position: 'absolute', bottom: 4, flexDirection: 'row', gap: 2 },
  dot: { width: 5, height: 5, borderRadius: radius.full },
  anniversaryDot: { backgroundColor: colors.warning },
  selectedDot: { backgroundColor: colors.onPrimary },
})
