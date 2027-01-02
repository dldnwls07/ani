import { useRef, useState } from 'react'
import { Keyboard, ScrollView, ScrollViewInstance, StyleSheet, View } from 'react-native'
import { format } from 'date-fns'
import { ko } from 'date-fns/locale'
import { DURATION_PRESET_MINUTES } from '@/domain/schedule/utils/scheduleDate'
import { FIVE_MINUTE_OPTIONS, HOUR_OPTIONS } from '@/domain/shared/localDate'
import { useCalendar } from '@/hooks/useCalendar'
import type { ScheduleForm } from '@/hooks/useScheduleForm'
import { FormRow } from '../ui/Form'
import { Chip, Txt } from '../ui/primitives'
import { colors, hitSlopFor, MIN_TOUCH_TARGET, radius, space } from '../ui/theme'
import { Touchable } from '../ui/Touchable'
import { MonthGrid, MonthNavigation } from './MonthGrid'

const VALUE_HEIGHT = 34
const OPTION_HEIGHT = MIN_TOUCH_TARGET
const VISIBLE_ROWS = 5
const CENTER_PAD = OPTION_HEIGHT * 2
const PICKER_HEIGHT = OPTION_HEIGHT * VISIBLE_ROWS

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
            <TimePicker value={edge.time} onChange={edge.onTimeChange} />
          )}
        </View>
      ))}
      {!times.isAllDay && (
        <View style={styles.presets}>
          {DURATION_PRESET_MINUTES.map((minutes) => {
            const selected = times.durationMinutes === minutes
            return (
              <Chip
                key={minutes}
                label={`${minutes / 60}시간`}
                kind={selected ? 'charcoal' : 'card'}
                selected={selected}
                onPress={() => {
                  times.setDuration(minutes)
                  setOpenField(null)
                }}
              />
            )
          })}
        </View>
      )}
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

function TimeColumn({
  options,
  selected,
  unit,
  onSelect,
}: {
  options: readonly string[]
  selected: string
  unit: string
  onSelect: (value: string) => void
}) {
  const listRef = useRef<ScrollViewInstance>(null)
  // Times off a 5-minute step (e.g. from a phone calendar) scroll to the option just before.
  const firstShown = options.filter((option) => option <= selected).at(-1) ?? options[0]
  const selectedIndex = Math.max(
    0,
    options.findIndex((option) => option === firstShown)
  )

  return (
    <ScrollView
      ref={listRef}
      nestedScrollEnabled
      showsVerticalScrollIndicator={false}
      snapToInterval={OPTION_HEIGHT}
      decelerationRate="fast"
      onLayout={() => listRef.current?.scrollTo({ y: selectedIndex * OPTION_HEIGHT, animated: false })}
      contentContainerStyle={styles.columnContent}
      style={styles.column}
    >
      {options.map((option, index) => {
        const isSelected = option === selected
        return (
          <Touchable
            key={option}
            accessibilityRole="button"
            accessibilityLabel={`${option}${unit}`}
            accessibilityState={{ selected: isSelected }}
            onPress={() => {
              onSelect(option)
              listRef.current?.scrollTo({ y: index * OPTION_HEIGHT, animated: true })
            }}
            style={[styles.option, isSelected && styles.optionSelected]}
          >
            <Txt
              variant={isSelected ? 'labelLg' : 'bodyMd'}
              color={isSelected ? colors.onPrimaryTint : colors.ink}
              tabular
            >
              {option}
            </Txt>
          </Touchable>
        )
      })}
    </ScrollView>
  )
}

function TimePicker({ value, onChange }: { value: string; onChange: (time: string) => void }) {
  const [selectedHour = '00', selectedMinute = '00'] = value.split(':')
  return (
    <View style={styles.pickerWrap}>
      <View style={styles.columnHeaders}>
        <Txt variant="labelSm" color={colors.inkMuted} style={styles.columnHeaderText}>
          시
        </Txt>
        <Txt variant="labelSm" color={colors.inkMuted} style={styles.columnHeaderText}>
          분
        </Txt>
      </View>
      <View style={styles.timeColumns}>
        <TimeColumn
          options={HOUR_OPTIONS}
          selected={selectedHour}
          unit="시"
          onSelect={(hour) => onChange(`${hour}:${selectedMinute}`)}
        />
        <View style={styles.columnDivider} />
        <TimeColumn
          options={FIVE_MINUTE_OPTIONS}
          selected={selectedMinute}
          unit="분"
          onSelect={(minute) => onChange(`${selectedHour}:${minute}`)}
        />
      </View>
    </View>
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
  pickerWrap: {
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
  },
  columnHeaders: {
    height: 32,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: colors.hairline,
    backgroundColor: colors.surfaceRaised,
  },
  columnHeaderText: { flex: 1, textAlign: 'center' },
  timeColumns: {
    flexDirection: 'row',
    height: PICKER_HEIGHT,
  },
  column: { flex: 1 },
  columnContent: { paddingVertical: CENTER_PAD },
  columnDivider: { width: 1, backgroundColor: colors.hairline },
  option: {
    height: OPTION_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.lg,
  },
  optionSelected: { backgroundColor: colors.primaryTint },
  presets: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
  },
})
