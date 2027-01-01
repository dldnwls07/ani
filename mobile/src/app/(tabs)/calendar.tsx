import { useCallback } from 'react'
import { StyleSheet, View } from 'react-native'
import { useFocusEffect } from 'expo-router'
import { format } from 'date-fns'
import { ko } from 'date-fns/locale'
import { doesScheduleOverlapDay } from '@/domain/schedule/utils/scheduleDate'
import { useAnniversaries } from '@/hooks/useAnniversaries'
import { useAuthStore } from '@/hooks/useAuthStore'
import { type CalendarView, useCalendar } from '@/hooks/useCalendar'
import { useScheduleForm } from '@/hooks/useScheduleForm'
import { useSchedules } from '@/hooks/useSchedules'
import { AgendaDay } from '../../features/AgendaDay'
import { MonthGrid, MonthNavigation } from '../../features/MonthGrid'
import { ScheduleSheet } from '../../features/ScheduleSheet'
import { Badge, Button, Card, Notice, Segmented, Txt } from '../../ui/primitives'
import { Screen } from '../../ui/Screen'
import { colors, ownerColors, space } from '../../ui/theme'

const VIEWS: { value: CalendarView; label: string }[] = [
  { value: 'month', label: '월' },
  { value: 'week', label: '주' },
  { value: 'agenda', label: '목록' },
]

export default function CalendarScreen() {
  const userId = useAuthStore((s) => s.user?.id)
  const calendar = useCalendar()
  const { selectedDate, view } = calendar
  const { schedules, error, isLoaded, clearError, deleteSchedule } = useSchedules(
    calendar.visibleRange
  )
  const anniversaries = useAnniversaries()
  const form = useScheduleForm(selectedDate)
  const { editing } = form

  // The partner's anniversaries are not delivered live, so they load when the screen opens.
  const { reload } = anniversaries
  useFocusEffect(useCallback(() => reload(), [reload]))

  const schedulesOn = (day: Date) => schedules.filter((s) => doesScheduleOverlapDay(s, day))
  const scheduleColorsOn = (day: Date) => {
    const creators = schedulesOn(day).map((s) => s.creatorId === userId)
    return [
      ...(creators.includes(true) ? [ownerColors.me] : []),
      ...(creators.includes(false) ? [ownerColors.partner] : []),
    ]
  }

  const agendaDays =
    view === 'agenda'
      ? calendar.calendarDays.filter(
          (day) => schedulesOn(day).length > 0 || anniversaries.titlesOn(day).length > 0
        )
      : [selectedDate]
  const isEmpty =
    view === 'agenda'
      ? agendaDays.length === 0
      : schedulesOn(selectedDate).length + anniversaries.savedOn(selectedDate).length === 0

  return (
    <>
      <Screen
        header={
          <>
            <Txt variant="headlineMd" accessibilityRole="header" tabular>
              {calendar.formatTitle()}
            </Txt>
            <MonthNavigation calendar={calendar} />
          </>
        }
      >
        <Notice message={error} onDismiss={clearError} />
        <Notice message={anniversaries.error} onDismiss={anniversaries.clearError} />
        <Segmented label="달력 보기" options={VIEWS} value={view} onChange={calendar.setView} />
        {view !== 'agenda' && (
          <Card style={styles.grid}>
            <MonthGrid
              calendar={calendar}
              anniversariesOn={anniversaries.titlesOn}
              scheduleColorsOn={scheduleColorsOn}
            />
          </Card>
        )}
        {view === 'agenda' && (
          <Button kind="outline" icon="add" label="일정 추가" onPress={form.openAdd} />
        )}
        {agendaDays.map((day) => (
          <View key={day.toISOString()} style={styles.agenda}>
            <View style={styles.agendaHeader}>
              <View style={styles.agendaTitle}>
                <Txt variant="titleMd" accessibilityRole="header" tabular>
                  {format(day, 'M월 d일 EEEE', { locale: ko })}
                </Txt>
                {anniversaries.milestonesOn(day).map((title) => (
                  <Badge
                    key={title}
                    label={title}
                    background={colors.warningTint}
                    color={colors.onWarningTint}
                  />
                ))}
              </View>
              {view !== 'agenda' && (
                <Button small kind="outline" icon="add" label="일정 추가" onPress={form.openAdd} />
              )}
            </View>
            <AgendaDay
              day={day}
              schedules={schedulesOn(day)}
              anniversaries={anniversaries.savedOn(day)}
              userId={userId}
              onEdit={form.openEdit}
              onDeleteAnniversary={anniversaries.remove}
            />
          </View>
        ))}
        {isLoaded && !error && isEmpty && (
          <Card>
            <Txt variant="bodySm" color={colors.inkSoft}>
              등록된 일정이 없어요
            </Txt>
          </Card>
        )}
      </Screen>
      <ScheduleSheet
        form={form}
        anniversaryForm={anniversaries.form}
        day={selectedDate}
        onDelete={
          editing && editing.creatorId === userId ? () => deleteSchedule(editing.id) : undefined
        }
      />
    </>
  )
}

const styles = StyleSheet.create({
  grid: { padding: space.lg },
  agenda: { gap: space.sm, paddingTop: space.xs },
  agendaHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
    marginBottom: space.xs,
  },
  agendaTitle: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm },
})
