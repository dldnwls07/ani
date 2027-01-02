import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { parseISO } from 'date-fns'
import {
  createRule,
  followStart,
  getDefaultUntil,
  MAX_COUNT,
  type RecurrenceRule,
  type SeriesStart,
} from '@/domain/schedule/utils/recurrence'
import { formatLocalDate } from '@/domain/shared/localDate'
import {
  getFrequencyLabel,
  getMonthWeekLabel,
  getRecurrenceLabel,
  RECURRENCE_OPTIONS,
  WEEKDAY_LABELS,
} from '@/hooks/recurrenceLabels'
import type { ScheduleForm } from '@/hooks/useScheduleForm'
import { FormRow, FormTextRow } from '../ui/Form'
import { Chip, Segmented, Txt } from '../ui/primitives'
import { colors, formRow, MIN_TOUCH_TARGET, radius, space } from '../ui/theme'
import { Touchable } from '../ui/Touchable'
import { DateField, ValueButton } from './ScheduleRangeFields'

const DEFAULT_COUNT = 10
const END_OPTIONS = [
  { value: 'never', label: '없음' },
  { value: 'until', label: '날짜' },
  { value: 'count', label: '횟수' },
] as const

type RuleProps = { rule: RecurrenceRule; setRule: (rule: RecurrenceRule) => void }

/** Most schedules do not repeat, so the choices stay folded behind the current one. */
export function RecurrenceFields({ repeat }: { repeat: NonNullable<ScheduleForm['repeat']> }) {
  const [isOpen, setIsOpen] = useState(false)
  const { setRule, start, startDate } = repeat
  const rule = repeat.rule && followStart(repeat.rule, start)
  const current = getFrequencyLabel(rule)

  return (
    <>
      <FormRow label="반복">
        <ValueButton
          label="반복"
          value={getRecurrenceLabel(rule)}
          expanded={isOpen}
          onPress={() => setIsOpen(!isOpen)}
        />
      </FormRow>
      {isOpen && (
        <View style={styles.options}>
          {RECURRENCE_OPTIONS.map(({ label, frequency, interval }) => (
            <Chip
              key={label}
              label={label}
              kind={label === current ? 'charcoal' : 'card'}
              selected={label === current}
              onPress={() => {
                setRule(
                  frequency && {
                    ...createRule(frequency),
                    ...rule,
                    // The chosen days only make sense for the same kind of rule.
                    ...(frequency !== rule?.frequency && { weekdays: [], monthWeek: null }),
                    frequency,
                    interval,
                  }
                )
                setIsOpen(false)
              }}
            />
          ))}
        </View>
      )}
      {rule?.frequency === 'WEEKLY' && <WeekdayRow rule={rule} setRule={setRule} start={start} />}
      {rule?.frequency === 'MONTHLY' && (
        <View style={[formRow, styles.monthDays]}>
          {[null, ...start.monthWeeks].map((monthWeek) => {
            const selected = monthWeek === rule.monthWeek
            return (
              <Chip
                key={monthWeek}
                label={
                  monthWeek === null
                    ? `${start.dayOfMonth}일`
                    : getMonthWeekLabel(monthWeek, start.weekday)
                }
                kind={selected ? 'charcoal' : 'card'}
                selected={selected}
                onPress={() =>
                  setRule({ ...rule, monthWeek, weekdays: monthWeek === null ? [] : [start.weekday] })
                }
              />
            )
          })}
        </View>
      )}
      {rule && <EndRows rule={rule} setRule={setRule} startDate={startDate} />}
    </>
  )
}

/** Without a choice it is the weekday the schedule starts on. One always stays chosen. */
function WeekdayRow({ rule, setRule, start }: RuleProps & { start: SeriesStart }) {
  const chosen = rule.weekdays.length > 0 ? rule.weekdays : [start.weekday]
  const toggle = (weekday: number) => {
    const weekdays = chosen.includes(weekday)
      ? chosen.filter((item) => item !== weekday)
      : [...chosen, weekday].sort()
    if (weekdays.length === 0) return
    // Left out, it stays with the schedule when that moves to another day.
    const isStart = weekdays.length === 1 && weekdays[0] === start.weekday
    setRule({ ...rule, weekdays: isStart ? [] : weekdays })
  }
  return (
    <View style={[formRow, styles.weekdays]}>
      {WEEKDAY_LABELS.map((label, weekday) => {
        const selected = chosen.includes(weekday)
        return (
          <Touchable
            key={label}
            accessibilityRole="button"
            accessibilityLabel={`${label}요일`}
            accessibilityState={{ selected }}
            onPress={() => toggle(weekday)}
            style={styles.weekday}
          >
            <View style={[styles.circle, selected && styles.chosen]}>
              <Txt
                variant="labelMd"
                color={selected ? colors.onCharcoal : colors.inkSoft}
                maxFontSizeMultiplier={1.2}
              >
                {label}
              </Txt>
            </View>
          </Touchable>
        )
      })}
    </View>
  )
}

function EndRows({ rule, setRule, startDate }: RuleProps & { startDate: Date }) {
  const end = rule.until !== null ? 'until' : rule.count !== null ? 'count' : 'never'
  return (
    <>
      <FormRow label="반복 끝">
        <View style={styles.segments}>
          <Segmented
            label="반복 끝"
            options={END_OPTIONS}
            value={end}
            onChange={(value) =>
              setRule({
                ...rule,
                until: value === 'until' ? (rule.until ?? getDefaultUntil(startDate)) : null,
                count: value === 'count' ? (rule.count ?? DEFAULT_COUNT) : null,
              })
            }
          />
        </View>
      </FormRow>
      {rule.until !== null && (
        <DateField
          label="마지막 날"
          value={parseISO(rule.until)}
          onChange={(day) => setRule({ ...rule, until: formatLocalDate(day) })}
        />
      )}
      {rule.count !== null && (
        <FormTextRow
          label="횟수"
          keyboardType="number-pad"
          maxLength={String(MAX_COUNT).length}
          // An empty field is 0, which cannot be saved.
          value={rule.count > 0 ? String(rule.count) : ''}
          onChangeText={(text) => setRule({ ...rule, count: Number(text.replace(/\D/g, '')) })}
        />
      )}
    </>
  )
}

const CIRCLE = 34

const styles = StyleSheet.create({
  options: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingBottom: space.lg,
  },
  monthDays: { justifyContent: 'flex-start', flexWrap: 'wrap', gap: space.sm, paddingVertical: space.sm },
  segments: { flex: 1, paddingVertical: space.sm },
  weekdays: { paddingHorizontal: space.sm, gap: 0 },
  weekday: { flex: 1, minHeight: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center' },
  circle: {
    width: CIRCLE,
    height: CIRCLE,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
  },
  chosen: { backgroundColor: colors.charcoal },
})
