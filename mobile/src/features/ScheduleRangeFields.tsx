import { useRef, useState } from 'react'
import { Keyboard, ScrollView, ScrollViewInstance, StyleSheet, View } from 'react-native'
import { format } from 'date-fns'
import { ko } from 'date-fns/locale'
import { HALF_HOUR_OPTIONS } from '@/domain/shared/localDate'
import { useCalendar } from '@/hooks/useCalendar'
import type { ScheduleForm } from '@/hooks/useScheduleForm'
import { FormRow } from '../ui/Form'
import { Txt } from '../ui/primitives'
import { colors, hitSlopFor, MIN_TOUCH_TARGET, radius, space } from '../ui/theme'
import { Touchable } from '../ui/Touchable'
import { MonthGrid, MonthNavigation } from './MonthGrid'

const VALUE_HEIGHT = 34

type OpenField = 'startDate' | 'startTime' | 'endDate' | 'endTime' | null

/** Start and end of a schedule. A tapped value opens its picker right below. */
export function ScheduleRangeFields({ times }: { times: ScheduleForm['times'] }) {
  const [openField, setOpenField] = useState<OpenField>(null)
  const edges = [
    {
      label: '시작',
      dateField: 'startDate',
      timeField: 'startTime',
      date: times.startDate,
      time: times.startTime,
      onDateChange: times.setStartDate,
      onTimeChange: times.setStartTime,
    },
    {
      label: '종료',
      dateField: 'endDate',
      timeField: 'endTime',
      date: times.endDate,
      time: times.endTime,
      onDateChange: times.setEndDate,
      onTimeChange: times.setEndTime,
    },
  ] as const

  const toggle = (field: OpenField) => setOpenField((open) => (open === field ? null : field))

  return (
    <>
      {edges.map((edge) => (
        <View key={edge.label}>
          <FormRow label={edge.label}>
            <ValueButton
              label={`${edge.label} 날짜`}
              value={format(edge.date, 'M월 d일 (EEE)', { locale: ko })}
              expanded={openField === edge.dateField}
              onPress={() => toggle(edge.dateField)}
            />
            {!times.isAllDay && (
              <ValueButton
                label={`${edge.label} 시간`}
                value={edge.time}
                expanded={openField === edge.timeField}
                onPress={() => toggle(edge.timeField)}
              />
            )}
          </FormRow>
          {openField === edge.dateField && (
            <DatePicker
              value={edge.date}
              onChange={(day) => {
                edge.onDateChange(day)
                setOpenField(null)
              }}
            />
          )}
          {!times.isAllDay && openField === edge.timeField && (
            <TimePicker
              value={edge.time}
              onChange={(time) => {
                edge.onTimeChange(time)
                setOpenField(null)
              }}
            />
          )}
        </View>
      ))}
    </>
  )
}

/** A single date with its picker. */
export function DateField({
  label,
  value,
  onChange,
}: {
  label: string
  value: Date
  onChange: (day: Date) => void
}) {
  const [isOpen, setIsOpen] = useState(false)
  return (
    <View>
      <FormRow label={label}>
        <ValueButton
          label={label}
          value={format(value, 'yyyy년 M월 d일 (EEE)', { locale: ko })}
          expanded={isOpen}
          onPress={() => setIsOpen(!isOpen)}
        />
      </FormRow>
      {isOpen && (
        <DatePicker
          value={value}
          onChange={(day) => {
            onChange(day)
            setIsOpen(false)
          }}
        />
      )}
    </View>
  )
}

interface ValueButtonProps {
  label: string
  value: string
  expanded: boolean
  onPress: () => void
}

/** The current value of a row. A tap opens its choices below. */
export function ValueButton({ label, value, expanded, onPress }: ValueButtonProps) {
  return (
    <Touchable
      accessibilityRole="button"
      accessibilityLabel={`${label} ${value}`}
      accessibilityState={{ expanded }}
      onPress={() => {
        // The keyboard would cover the picker that opens below.
        Keyboard.dismiss()
        onPress()
      }}
      hitSlop={hitSlopFor(MIN_TOUCH_TARGET, VALUE_HEIGHT)}
      style={[styles.value, expanded && styles.valueOpen]}
    >
      <Txt variant="labelLg" color={expanded ? colors.onPrimaryTint : colors.ink} tabular>
        {value}
      </Txt>
    </Touchable>
  )
}

function DatePicker({ value, onChange }: { value: Date; onChange: (day: Date) => void }) {
  const calendar = useCalendar(value)
  return (
    <View style={styles.calendar}>
      <View style={styles.calendarHeader}>
        <Txt variant="titleMd" tabular>
          {calendar.formatTitle()}
        </Txt>
        <MonthNavigation calendar={calendar} />
      </View>
      <MonthGrid mode="picker" calendar={{ ...calendar, setSelectedDate: onChange }} />
    </View>
  )
}

function TimePicker({ value, onChange }: { value: string; onChange: (time: string) => void }) {
  const listRef = useRef<ScrollViewInstance>(null)
  // Times that are not on a half hour (from other sources) scroll to the slot before.
  const firstShown = HALF_HOUR_OPTIONS.filter((time) => time <= value).at(-1)
  return (
    <ScrollView
      ref={listRef}
      nestedScrollEnabled
      style={styles.list}
    >
      {HALF_HOUR_OPTIONS.map((time) => {
        const selected = time === value
        return (
          <Touchable
            key={time}
            accessibilityRole="button"
            accessibilityLabel={time}
            accessibilityState={{ selected }}
            onPress={() => onChange(time)}
            onLayout={
              time === firstShown
                ? ({ nativeEvent }) =>
                    listRef.current?.scrollTo({ y: nativeEvent.layout.y, animated: false })
                : undefined
            }
            style={[styles.option, selected && styles.optionSelected]}
          >
            <Txt
              variant={selected ? 'labelLg' : 'bodyMd'}
              color={selected ? colors.onPrimaryTint : colors.ink}
              tabular
            >
              {time}
            </Txt>
          </Touchable>
        )
      })}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  value: {
    minHeight: VALUE_HEIGHT,
    justifyContent: 'center',
    paddingHorizontal: space.md,
    backgroundColor: colors.surface,
    borderRadius: radius.sm,
  },
  valueOpen: { backgroundColor: colors.primaryTint },
  calendar: { gap: space.sm, paddingHorizontal: space.md, paddingBottom: space.md },
  calendarHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  list: {
    // The half row shows that there is more to scroll.
    height: MIN_TOUCH_TARGET * 4.5,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
  },
  option: { minHeight: MIN_TOUCH_TARGET, justifyContent: 'center', paddingHorizontal: space.lg },
  optionSelected: { backgroundColor: colors.primaryTint },
})
