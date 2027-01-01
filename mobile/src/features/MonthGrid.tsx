import { Pressable, StyleSheet, View } from 'react-native'
import { format, isSameDay } from 'date-fns'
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
        label="이전 달"
        onPress={calendar.prevMonth}
        style={styles.arrow}
      />
      <IconButton
        icon="chevron_right"
        label="다음 달"
        onPress={calendar.nextMonth}
        style={styles.arrow}
      />
    </View>
  )
}

interface MonthGridProps {
  calendar: Calendar
  anniversaries?: { date: Date; title: string }[]
  hasSchedule?: (day: Date) => boolean
}

export function MonthGrid({ calendar, anniversaries = [], hasSchedule }: MonthGridProps) {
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
      <View style={styles.days}>
        {calendar.calendarDays.map((day) => (
          <DayCell
            key={day.toISOString()}
            day={day}
            inMonth={calendar.isSameMonth(day)}
            selected={calendar.isSelected(day)}
            today={calendar.isToday(day)}
            anniversary={anniversaries.find(({ date }) => isSameDay(date, day))?.title}
            scheduled={hasSchedule?.(day) ?? false}
            onPress={() => calendar.setSelectedDate(day)}
          />
        ))}
      </View>
    </View>
  )
}

interface DayCellProps {
  day: Date
  inMonth: boolean
  selected: boolean
  today: boolean
  anniversary?: string
  scheduled: boolean
  onPress: () => void
}

function DayCell({ day, inMonth, selected, today, anniversary, scheduled, onPress }: DayCellProps) {
  if (!inMonth) {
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
    scheduled && '일정 있음',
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
          anniversary !== undefined && styles.anniversary,
          selected && styles.selected,
          pressed && styles.pressed,
        ]}
      >
        <Txt variant={selected || anniversary ? 'labelMd' : 'bodySm'} color={color} tabular>
          {format(day, 'd')}
        </Txt>
        {(anniversary || scheduled) && (
          <View
            style={[
              styles.dot,
              anniversary !== undefined && styles.anniversaryDot,
              selected && styles.selectedDot,
            ]}
          />
        )}
      </Pressable>
    </View>
  )
}

const styles = StyleSheet.create({
  navigation: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  arrow: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.hairline },
  month: { gap: space.sm },
  weekdays: { flexDirection: 'row', paddingBottom: space.xs },
  weekday: { flex: 1, textAlign: 'center' },
  days: { flexDirection: 'row', flexWrap: 'wrap', rowGap: space.xs },
  cell: { width: `${100 / 7}%`, height: 40, alignItems: 'center', justifyContent: 'center' },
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
  dot: {
    width: 4,
    height: 4,
    marginTop: 2,
    borderRadius: radius.full,
    backgroundColor: colors.inkSoft,
  },
  anniversaryDot: { width: 6, height: 6, backgroundColor: colors.warning },
  selectedDot: { backgroundColor: colors.onPrimary },
})
