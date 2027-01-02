import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { parseISO } from 'date-fns'
import {
  createRule,
  getDefaultUntil,
  getMonthWeek,
  MAX_COUNT,
  type RecurrenceRule,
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

type RuleProps = { rule: RecurrenceRule; setRule: (rule: RecurrenceRule) => void; startDate: Date }

/** Most schedules do not repeat, so the choices stay folded behind the current one. */
export function RecurrenceFields({ repeat }: { repeat: NonNullable<ScheduleForm['repeat']> }) {
  const [isOpen, setIsOpen] = useState(false)
  const { setRule, startDate } = repeat
  const byWeek = { weekdays: [startDate.getDay()], monthWeek: getMonthWeek(startDate.getDate()) }
  // "The second Saturday" is the day the schedule starts on, also after that day was changed.
  const rule = repeat.rule && repeat.rule.monthWeek !== null ? { ...repeat.rule, ...byWeek } : repeat.rule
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
                    ...createRule(frequency, interval),
                    until: rule?.until ?? null,
                    count: rule?.count ?? null,
                    weekdays: frequency === rule?.frequency && frequency === 'WEEKLY' ? rule.weekdays : [],
                  }
                )
                setIsOpen(false)
              }}
            />
          ))}
        </View>
      )}
      {rule?.frequency === 'WEEKLY' && <WeekdayRow rule={rule} setRule={setRule} startDate={startDate} />}
      {rule?.frequency === 'MONTHLY' && (
        <FormRow label="매월">
          <View style={styles.segments}>
            <Segmented
              label="매월"
              options={[
                { value: 'date', label: `${startDate.getDate()}일` },
                { value: 'week', label: getMonthWeekLabel(byWeek.monthWeek, byWeek.weekdays[0]) },
              ]}
              value={rule.monthWeek === null ? 'date' : 'week'}
              onChange={(value) =>
                setRule({ ...rule, ...(value === 'week' ? byWeek : { weekdays: [], monthWeek: null }) })
              }
            />
          </View>
        </FormRow>
      )}
      {rule && <EndRows rule={rule} setRule={setRule} startDate={startDate} />}
    </>
  )
}

/** Without a choice it is the weekday the schedule starts on. One always stays chosen. */
function WeekdayRow({ rule, setRule, startDate }: RuleProps) {
  const chosen = rule.weekdays.length > 0 ? rule.weekdays : [startDate.getDay()]
  const toggle = (weekday: number) => {
    const weekdays = chosen.includes(weekday)
      ? chosen.filter((item) => item !== weekday)
      : [...chosen, weekday].sort()
    if (weekdays.length > 0) setRule({ ...rule, weekdays })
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

function EndRows({ rule, setRule, startDate }: RuleProps) {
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
