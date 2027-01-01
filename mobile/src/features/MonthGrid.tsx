import { StyleSheet, View } from 'react-native'
import { format } from 'date-fns'
import { ko } from 'date-fns/locale'
import { useCalendar } from '@/hooks/useCalendar'
import { Icon } from '../ui/Icon'
import { Button, IconButton, Txt } from '../ui/primitives'
import { borders, colors, MIN_TOUCH_TARGET, ownerMeta, radius, space } from '../ui/theme'
import { Touchable } from '../ui/Touchable'

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']
const LEGEND_OWNERS = ['ME', 'PARTNER', 'BOTH'] as const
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
  anniversariesOn?: (day: Date) => string[]
  /** Dot colours of the day's schedules, one per person. */
  scheduleColorsOn?: (day: Date) => string[]
  /** Shows color+label legend strip below the calendar (main calendar view). */
  showLegend?: boolean
}

/** A grid of the visible days: whole weeks of a month, or one week. */
export function MonthGrid({
  calendar,
  anniversariesOn,
  scheduleColorsOn,
  showLegend = false,
}: MonthGridProps) {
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
      {showLegend && (
        <View style={styles.legend}>
          {LEGEND_OWNERS.map((owner) => {
            const meta = ownerMeta[owner]
            return (
              <View key={owner} style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: meta.dot }]} />
                <Txt variant="labelSm" color={colors.inkMuted}>
                  {meta.label}
                </Txt>
              </View>
            )
          })}
          <View style={styles.legendItem}>
            <Icon name="favorite_fill" size={10} color={colors.primary} />
            <Txt variant="labelSm" color={colors.inkMuted}>
              기념일
            </Txt>
          </View>
        </View>
      )}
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
        <View style={[styles.dayCircle, styles.outOfPeriod]}>
          <Txt variant="bodySm" color={colors.inkMuted} tabular>
            {format(day, 'd')}
          </Txt>
        </View>
      </View>
    )
  }

  const weekday = day.getDay()
  const color = selected
    ? colors.onPrimary
    : anniversary !== ''
      ? colors.onPrimaryTint
      : today
        ? colors.primary
        : weekday === 0
          ? colors.onPrimaryTint
          : weekday === 6
            ? colors.saturday
            : colors.ink
  const label = [
    format(day, 'M월 d일 EEEE', { locale: ko }),
    today && '오늘',
    anniversary,
    scheduleColors.length > 0 && '일정 있음',
  ]

  return (
    <View style={styles.cell}>
      <Touchable
        accessibilityRole="button"
        accessibilityLabel={label.filter(Boolean).join(', ')}
        accessibilityState={{ selected }}
        onPress={onPress}
        style={styles.dayPressable}
      >
        <View
          style={[
            styles.dayCircle,
            anniversary !== '' && !selected && styles.anniversary,
            today && !selected && styles.today,
            selected && styles.selected,
          ]}
        >
          <Txt
            variant={selected || anniversary !== '' || today ? 'labelMd' : 'bodySm'}
            color={color}
            tabular
          >
            {format(day, 'd')}
          </Txt>
        </View>
        <View style={styles.indicators}>
          {anniversary !== '' && (
            <Icon name="favorite_fill" size={9} color={colors.primary} />
          )}
          {scheduleColors.slice(0, 3).map((dotColor) => (
            <View key={dotColor} style={[styles.dot, { backgroundColor: dotColor }]} />
          ))}
        </View>
      </Touchable>
    </View>
  )
}

const styles = StyleSheet.create({
  navigation: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  todayButton: { borderRadius: radius.full },
  arrow: { backgroundColor: colors.track, borderRadius: radius.full },
  month: { gap: space.xs },
  weekdays: {
    flexDirection: 'row',
    paddingBottom: space.sm,
    marginBottom: space.xs,
    borderBottomWidth: borders.hairline,
    borderBottomColor: colors.hairline,
  },
  weekday: { flex: 1, textAlign: 'center' },
  // Rows of equal columns: percentage widths can round up and push Saturday to the next line.
  week: { flexDirection: 'row' },
  cell: { flex: 1, minHeight: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'flex-start', paddingTop: 2 },
  dayPressable: {
    width: '100%',
    minHeight: MIN_TOUCH_TARGET,
    alignItems: 'center',
    justifyContent: 'flex-start',
    gap: 3,
  },
  dayCircle: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
  },
  outOfPeriod: { opacity: 0.4 },
  today: { borderWidth: borders.ring, borderColor: colors.primary },
  anniversary: { backgroundColor: colors.primaryTint },
  selected: { backgroundColor: colors.primary },
  indicators: {
    height: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  dot: { width: 5, height: 5, borderRadius: radius.full },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.lg,
    marginTop: space.md,
    paddingTop: space.sm,
    borderTopWidth: borders.hairline,
    borderTopColor: colors.hairline,
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot: { width: 6, height: 6, borderRadius: radius.full },
})
