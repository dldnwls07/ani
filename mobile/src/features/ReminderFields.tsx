import { Linking, StyleSheet, View } from 'react-native'
import { getReminderOptions } from '@/hooks/reminderLabels'
import type { ScheduleForm } from '@/hooks/useScheduleForm'
import { Notice } from '../ui/primitives'
import { space } from '../ui/theme'
import { ChoiceRow } from './ChoiceRow'

/** An alert on the phone of whoever sets it. */
export function ReminderFields({
  form: { reminder, reminderError, retryReminders },
}: {
  form: Pick<ScheduleForm, 'reminder' | 'reminderError' | 'retryReminders'>
}) {
  if (!reminder) {
    return (
      reminderError && (
        <View style={[styles.notice, styles.alone]}>
          <Notice message={reminderError} onRetry={retryReminders} />
        </View>
      )
    )
  }
  return (
    <>
      <ChoiceRow
        label="알림"
        options={getReminderOptions(reminder.isAllDay)}
        value={reminder.minutesBefore}
        onChange={(minutes) => void reminder.choose(minutes)}
      />
      {reminder.isBlocked && (
        <View style={styles.notice}>
          <Notice
            message="설정에서 알림을 켜야 울려요"
            action={{ label: '설정 열기', onPress: () => void Linking.openSettings() }}
          />
        </View>
      )}
    </>
  )
}

const styles = StyleSheet.create({
  notice: { paddingHorizontal: space.lg, paddingBottom: space.md },
  alone: { paddingTop: space.md },
})
