import { useMemo } from 'react'
import { PanResponder, StyleSheet, View } from 'react-native'
import { format } from 'date-fns'
import { ko } from 'date-fns/locale'
import { useCalendar, type CalendarView } from '@/hooks/useCalendar'
import { type MonthItem } from '@/hooks/monthLayout'
import { useHolidayName } from '@/hooks/useHolidays'
import { WEEKDAY_LABELS } from '@/hooks/recurrenceLabels'
import { doesScheduleOverlapDay } from '@/domain/schedule/utils/scheduleDate'
import { Button, IconButton, Txt } from '../ui/primitives'
import { borders, colors, MIN_TOUCH_TARGET, radius, space } from '../ui/theme'
import { Touchable } from '../ui/Touchable'
import { MonthBars, monthCellHeight } from './MonthBars'

type Calendar = ReturnType<typeof useCalendar>

const MONTH_STEP = { previous: '이전 달', next: '다음 달' }
const STEP_LABELS: Record<CalendarView, { previous: string; next: string }> = {
  month: MONTH_STEP,
  agenda: MONTH_STEP,
  week: { previous: '이전 주', next: '다음 주' },
  day: { previous: '전날', next: '다음 날' },
}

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
        label={STEP_LABELS[calendar.view].previous}
        size={36}
        onPress={calendar.showPrevious}
        style={styles.arrow}
      />
      <IconButton
        icon="chevron_right"
        label={STEP_LABELS[calendar.view].next}
        size={36}
        onPress={calendar.showNext}
        style={styles.arrow}
      />
    </View>
  )
}

export const SWIPE_EDGE_GUARD = 24
const SWIPE_CAPTURE_DX = 16
const SWIPE_DISTANCE = 56
const SWIPE_VELOCITY = 0.5

/** Keeps left-edge system back gestures and vertical scrolling free from horizontal month swipes. */
export function shouldCaptureMonthSwipe(x0: number, dx: number, dy: number): boolean {
  return x0 > SWIPE_EDGE_GUARD && Math.abs(dx) > SWIPE_CAPTURE_DX && Math.abs(dx) > Math.abs(dy) * 1.5
}

export function getSwipeDirection(dx: number, vx: number): 'next' | 'previous' | null {
  if (dx <= -SWIPE_DISTANCE || (dx < -SWIPE_CAPTURE_DX && vx <= -SWIPE_VELOCITY)) return 'next'
  if (dx >= SWIPE_DISTANCE || (dx > SWIPE_CAPTURE_DX && vx >= SWIPE_VELOCITY)) return 'previous'
  return null
}

type MonthGridProps = { calendar: Calendar } & (
  | /** Chooses one date. */ { mode: 'picker' }
  | /** The calendar screen, with what is on each day. */ {
      mode: 'bars'
      items: readonly MonthItem[]
      onSwipePrevious?: () => void
      onSwipeNext?: () => void
    }
)

/** Red Sundays and blue Saturdays, as on a printed calendar. */
function getWeekdayColor(weekday: number, other: string): string {
  if (weekday === 0) return colors.onPrimaryTint
  return weekday === 6 ? colors.saturday : other
}

/** The same for one day, which is also red on a public holiday. */
export function getDateColor(day: Date, other: string, isHoliday: boolean): string {
  return getWeekdayColor(isHoliday ? 0 : day.getDay(), other)
}

/** A grid of the visible days, in whole weeks. */
export function MonthGrid(props: MonthGridProps) {
  const { calendar, mode } = props
  const items = props.mode === 'bars' ? props.items : []
  const onSwipePrevious = props.mode === 'bars' ? props.onSwipePrevious : undefined
  const onSwipeNext = props.mode === 'bars' ? props.onSwipeNext : undefined
  const canSwipe = Boolean(onSwipePrevious || onSwipeNext)
  const isPicker = mode === 'picker'

  const swipe = useMemo(
    () =>
      canSwipe
        ? PanResponder.create({
            onMoveShouldSetPanResponder: (_event, { x0, dx, dy }) =>
              shouldCaptureMonthSwipe(x0, dx, dy),
            onPanResponderTerminationRequest: () => false,
            onPanResponderRelease: (_event, { dx, vx }) => {
              const direction = getSwipeDirection(dx, vx)
              if (direction === 'next') onSwipeNext?.()
              else if (direction === 'previous') onSwipePrevious?.()
            },
          })
        : null,
    [canSwipe, onSwipeNext, onSwipePrevious]
  )

  const { calendarDays } = calendar
  const weeks = Array.from({ length: calendarDays.length / 7 }, (_, i) =>
    calendarDays.slice(i * 7, i * 7 + 7)
  )

  return (
    <View style={isPicker && styles.picker} {...(swipe ? swipe.panHandlers : undefined)}>
      <View style={styles.weekdays}>
        {WEEKDAY_LABELS.map((weekday, index) => (
          <Txt
            key={weekday}
            variant="labelSm"
            color={getWeekdayColor(index, colors.inkMuted)}
            style={styles.weekday}
          >
            {weekday}
          </Txt>
        ))}
      </View>
      {weeks.map((week) => (
        <View key={week[0].toISOString()} style={[styles.week, !isPicker && styles.ruled]}>
          {week.map((day) => (
            <DayCell
              key={day.toISOString()}
              day={day}
              isPicker={isPicker}
              inPeriod={calendar.isInPeriod(day)}
              selected={calendar.isSelected(day)}
              today={calendar.isToday(day)}
              items={items.filter((item) => doesScheduleOverlapDay(item, day))}
              onPress={() => calendar.setSelectedDate(day)}
            />
          ))}
          {!isPicker && <MonthBars week={week} items={items} />}
        </View>
      ))}
    </View>
  )
}

interface DayCellProps {
  day: Date
  isPicker: boolean
  inPeriod: boolean
  selected: boolean
  today: boolean
  /** What is on the day. Nothing in the date picker. */
  items: readonly MonthItem[]
  onPress: () => void
}

interface DayNumberProps {
  day: Date
  filled: boolean
  today: boolean
  inPeriod?: boolean
  isSmall: boolean
}

function getDayColor({ day, filled, inPeriod, today }: DayNumberProps, isHoliday: boolean): string {
  if (filled) return colors.onPrimary
  if (!inPeriod) return colors.inkMuted
  if (today) return colors.primary
  return getDateColor(day, colors.ink, isHoliday)
}

/** The day of the month, in the circle that marks today or the picked day. */
export function DayNumber({ inPeriod = true, ...props }: DayNumberProps) {
  const { day, filled, today, isSmall } = props
  const isHoliday = Boolean(useHolidayName(day))
  return (
    <View
      style={[
        styles.dayCircle,
        isSmall && styles.smallCircle,
        today && !filled && styles.today,
        filled && styles.filled,
        !inPeriod && styles.outOfPeriod,
      ]}
    >
      <Txt
        variant={filled || today ? 'labelMd' : 'bodySm'}
        color={getDayColor({ ...props, inPeriod }, isHoliday)}
        tabular
        maxFontSizeMultiplier={1.2}
      >
        {format(day, 'd')}
      </Txt>
    </View>
  )
}

function DayCell({ day, isPicker, inPeriod, selected, today, items, onPress }: DayCellProps) {
  const holidayName = useHolidayName(day)
  // On the calendar, today fills the number and selection outlines the whole cell.
  const filled = isPicker ? selected : today
  const number = (
    <DayNumber day={day} filled={filled} today={today} inPeriod={inPeriod} isSmall={!isPicker} />
  )
  const cellStyle = [styles.cell, !isPicker && { height: monthCellHeight }]

  if (!inPeriod) return <View style={cellStyle}>{number}</View>

  const anniversaries = items.filter((item) => item.tone === 'ANNIVERSARY')
  const label = [
    format(day, 'M월 d일 EEEE', { locale: ko }),
    holidayName,
    today && '오늘',
    ...anniversaries.map((item) => item.title),
    items.length > anniversaries.length && '일정 있음',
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
