import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { parseISO } from 'date-fns'
import { getDefaultUntil } from '@/domain/schedule/utils/recurrence'
import { formatLocalDate } from '@/domain/shared/localDate'
import { getRecurrenceLabel, RECURRENCE_OPTIONS } from '@/hooks/recurrenceLabels'
import type { ScheduleForm } from '@/hooks/useScheduleForm'
import { FormRow } from '../ui/Form'
import { Chip, SwitchRow } from '../ui/primitives'
import { space } from '../ui/theme'
import { DateField, ValueButton } from './ScheduleRangeFields'

/** Most schedules do not repeat, so the choices stay folded behind the current one. */
export function RecurrenceFields({ repeat }: { repeat: NonNullable<ScheduleForm['repeat']> }) {
  const [isOpen, setIsOpen] = useState(false)
  const { rule, setRule, startDate } = repeat
  const current = getRecurrenceLabel(rule)

  return (
    <>
      <FormRow label="반복">
        <ValueButton
          label="반복"
          value={current}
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
                setRule(frequency && { frequency, interval, until: rule?.until ?? null })
                setIsOpen(false)
              }}
            />
          ))}
        </View>
      )}
      {rule && (
        <SwitchRow
          label="반복 종료일"
          value={rule.until !== null}
          onToggle={() =>
            setRule({ ...rule, until: rule.until ? null : getDefaultUntil(startDate) })
          }
        />
      )}
      {rule?.until && (
        <DateField
          label="마지막 날"
          value={parseISO(rule.until)}
          onChange={(day) => setRule({ ...rule, until: formatLocalDate(day) })}
        />
      )}
    </>
  )
}

const styles = StyleSheet.create({
  options: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingBottom: space.lg,
  },
})
