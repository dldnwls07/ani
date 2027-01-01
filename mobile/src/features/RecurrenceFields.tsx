import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { addMonths, format, parseISO } from 'date-fns'
import { getRecurrenceLabel, RECURRENCE_OPTIONS } from '@/hooks/recurrenceLabels'
import { useScheduleForm } from '@/hooks/useScheduleForm'
import { FormRow } from '../ui/Form'
import { Chip, SwitchRow } from '../ui/primitives'
import { space } from '../ui/theme'
import { DateField, ValueButton } from './ScheduleRangeFields'

const toDay = (date: Date) => format(date, 'yyyy-MM-dd')

/** Most schedules do not repeat, so the choices stay folded behind the current one. */
export function RecurrenceFields({ form }: { form: ReturnType<typeof useScheduleForm> }) {
  const [isOpen, setIsOpen] = useState(false)
  const { recurrence, setRecurrence, startDate } = form
  const current = getRecurrenceLabel(recurrence)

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
                setRecurrence(
                  frequency && { frequency, interval, until: recurrence?.until ?? null }
                )
                setIsOpen(false)
              }}
            />
          ))}
        </View>
      )}
      {recurrence && (
        <SwitchRow
          label="반복 종료일"
          value={recurrence.until !== null}
          onToggle={() =>
            setRecurrence({
              ...recurrence,
              until: recurrence.until ? null : toDay(addMonths(startDate, 3)),
            })
          }
        />
      )}
      {recurrence?.until && (
        <DateField
          label="마지막 날"
          value={parseISO(recurrence.until)}
          onChange={(day) => setRecurrence({ ...recurrence, until: toDay(day) })}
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
