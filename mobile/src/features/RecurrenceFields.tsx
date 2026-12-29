import { StyleSheet, View } from 'react-native'
import { addMonths, format, parseISO } from 'date-fns'
import { getRecurrenceLabel, RECURRENCE_OPTIONS } from '@/hooks/recurrenceLabels'
import { useScheduleForm } from '@/hooks/useScheduleForm'
import { Chip, SwitchRow, Txt } from '../ui/primitives'
import { space } from '../ui/theme'
import { DateField } from './ScheduleRangeFields'

const toDay = (date: Date) => format(date, 'yyyy-MM-dd')

export function RecurrenceFields({ form }: { form: ReturnType<typeof useScheduleForm> }) {
  const { recurrence, setRecurrence, startDate } = form
  const current = getRecurrenceLabel(recurrence)

  return (
    <View style={styles.container}>
      <Txt variant="labelMd">반복</Txt>
      <View style={styles.options}>
        {RECURRENCE_OPTIONS.map(({ label, frequency, interval }) => (
          <Chip
            key={label}
            label={label}
            kind={label === current ? 'charcoal' : 'card'}
            selected={label === current}
            onPress={() =>
              setRecurrence(
                frequency && { frequency, interval, until: recurrence?.until ?? null }
              )
            }
          />
        ))}
      </View>
      {recurrence && (
        <SwitchRow
          label="반복 종료일 정하기"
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
          label="종료일"
          value={parseISO(recurrence.until)}
          onChange={(day) => setRecurrence({ ...recurrence, until: toDay(day) })}
        />
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  container: { gap: space.sm },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
})
