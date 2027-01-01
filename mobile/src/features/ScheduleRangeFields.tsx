import { useRef, useState } from 'react'
import { Keyboard, ScrollView, ScrollViewInstance, StyleSheet, View } from 'react-native'
import { format } from 'date-fns'
import { ko } from 'date-fns/locale'
import { HALF_HOUR_OPTIONS } from '@/domain/shared/localDate'
import { useCalendar } from '@/hooks/useCalendar'
import { useScheduleForm } from '@/hooks/useScheduleForm'
import { Card, Txt } from '../ui/primitives'
import { colors, MIN_TOUCH_TARGET, radius, space } from '../ui/theme'
import { Touchable } from '../ui/Touchable'
import { MonthGrid, MonthNavigation } from './MonthGrid'

type OpenField = 'startDate' | 'startTime' | 'endDate' | 'endTime' | null

/** Start and end of a schedule. A tapped value opens its picker right below. */
export function ScheduleRangeFields({ form }: { form: ReturnType<typeof useScheduleForm> }) {
  const [openField, setOpenField] = useState<OpenField>(null)
  const edges = [
    {
      label: '시작',
      dateField: 'startDate',
      timeField: 'startTime',
      date: form.startDate,
      time: form.startTime,
      onDateChange: form.setStartDate,
      onTimeChange: form.setStartTime,
    },
    {
      label: '종료',
      dateField: 'endDate',
      timeField: 'endTime',
      date: form.endDate,
      time: form.endTime,
      onDateChange: form.setEndDate,
      onTimeChange: form.setEndTime,
    },
  ] as const

  const toggle = (field: OpenField) => setOpenField((open) => (open === field ? null : field))

  return (
    <View style={styles.container}>
      {edges.map((edge) => (
        <View key={edge.label} style={styles.edge}>
          <View style={styles.row}>
            <Txt variant="labelMd" style={styles.label}>
              {edge.label}
            </Txt>
            <ValueButton
              label={`${edge.label} 날짜`}
              value={format(edge.date, 'M월 d일 (EEE)', { locale: ko })}
              expanded={openField === edge.dateField}
              onPress={() => toggle(edge.dateField)}
              wide
            />
            {!form.isAllDay && (
              <ValueButton
                label={`${edge.label} 시간`}
                value={edge.time}
                expanded={openField === edge.timeField}
                onPress={() => toggle(edge.timeField)}
              />
            )}
          </View>
          {openField === edge.dateField && (
            <DatePicker
              value={edge.date}
              onChange={(day) => {
                edge.onDateChange(day)
                setOpenField(null)
              }}
            />
          )}
          {!form.isAllDay && openField === edge.timeField && (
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
    </View>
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
    <View style={styles.edge}>
      <View style={styles.row}>
        <Txt variant="labelMd" style={styles.label}>
          {label}
        </Txt>
        <ValueButton
          label={label}
          value={format(value, 'yyyy년 M월 d일 (EEE)', { locale: ko })}
          expanded={isOpen}
          onPress={() => setIsOpen(!isOpen)}
          wide
        />
      </View>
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
  wide?: boolean
}

function ValueButton({ label, value, expanded, onPress, wide }: ValueButtonProps) {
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
      style={[styles.value, wide && styles.wide, expanded && styles.valueOpen]}
    >
      <Txt variant="labelLg" tabular>
        {value}
      </Txt>
    </Touchable>
  )
}

function DatePicker({ value, onChange }: { value: Date; onChange: (day: Date) => void }) {
  const calendar = useCalendar(value)
  return (
    <Card style={styles.calendar}>
      <View style={styles.calendarHeader}>
        <Txt variant="titleMd" tabular>
          {calendar.formatTitle()}
        </Txt>
        <MonthNavigation calendar={calendar} />
      </View>
      <MonthGrid calendar={{ ...calendar, setSelectedDate: onChange }} />
    </Card>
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
  container: { gap: space.sm },
  edge: { gap: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  label: { width: 32 },
  value: {
    flex: 2,
    minHeight: MIN_TOUCH_TARGET,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.md,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: radius.md,
  },
  wide: { flex: 3 },
  valueOpen: { borderColor: colors.charcoal },
  calendar: { padding: space.md },
  calendarHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  list: {
    height: MIN_TOUCH_TARGET * 4,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: radius.md,
  },
  option: { minHeight: MIN_TOUCH_TARGET, justifyContent: 'center', paddingHorizontal: space.lg },
  optionSelected: { backgroundColor: colors.primaryTint },
})
