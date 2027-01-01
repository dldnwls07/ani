import { useMemo } from 'react'
import { StyleSheet, View } from 'react-native'
import { format, isSameDay } from 'date-fns'
import { ko } from 'date-fns/locale'
import { listAnniversaries } from '@/domain/couple/utils/anniversary'
import type { Schedule } from '@/domain/schedule/entities/Schedule'
import { doesScheduleOverlapDay } from '@/domain/schedule/utils/scheduleDate'
import { useAuthStore } from '@/hooks/useAuthStore'
import { useCalendar } from '@/hooks/useCalendar'
import { useCoupleStore } from '@/hooks/useCoupleStore'
import { useMonthlySchedules } from '@/hooks/useMonthlySchedules'
import { useScheduleForm } from '@/hooks/useScheduleForm'
import { MonthGrid, MonthNavigation } from '../../features/MonthGrid'
import { ScheduleSheet } from '../../features/ScheduleSheet'
import { Icon } from '../../ui/Icon'
import { Badge, Button, Card, IconButton, Notice, Txt } from '../../ui/primitives'
import { Screen } from '../../ui/Screen'
import { colors, space } from '../../ui/theme'

export default function CalendarScreen() {
  const userId = useAuthStore((s) => s.user?.id)
  const connectionDate = useCoupleStore((s) => s.couple?.connectionDate)
  const calendar = useCalendar()
  const { selectedDate } = calendar
  const { schedules, error, isLoaded, clearError, deleteSchedule } = useMonthlySchedules(
    calendar.currentMonth
  )
  const form = useScheduleForm(selectedDate)
  const anniversaries = useMemo(
    () => (connectionDate ? listAnniversaries(connectionDate) : []),
    [connectionDate]
  )

  const agenda = schedules.filter((schedule) => doesScheduleOverlapDay(schedule, selectedDate))
  const anniversary = anniversaries.find(({ date }) => isSameDay(date, selectedDate))
  const { editing } = form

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
        <Card style={styles.month}>
          <MonthGrid
            calendar={calendar}
            anniversaries={anniversaries}
            hasSchedule={(day) => schedules.some((s) => doesScheduleOverlapDay(s, day))}
          />
        </Card>
        <View style={styles.agenda}>
          <View style={styles.agendaHeader}>
            <View style={styles.agendaTitle}>
              <Txt variant="titleMd" accessibilityRole="header" tabular>
                {format(selectedDate, 'M월 d일 EEEE', { locale: ko })}
              </Txt>
              {anniversary && (
                <Badge
                  label={anniversary.title}
                  background={colors.warningTint}
                  color={colors.onWarningTint}
                />
              )}
            </View>
            <Button small kind="outline" icon="add" label="일정 추가" onPress={form.openAdd} />
          </View>
          {agenda.map((schedule) => (
            <AgendaRow
              key={schedule.id}
              schedule={schedule}
              onEdit={() => form.openEdit(schedule)}
            />
          ))}
          {isLoaded && !error && agenda.length === 0 && (
            <Card>
              <Txt variant="bodySm" color={colors.inkSoft}>
                등록된 일정이 없어요
              </Txt>
            </Card>
          )}
        </View>
      </Screen>
      <ScheduleSheet
        form={form}
        onDelete={
          editing && editing.creatorId === userId ? () => deleteSchedule(editing.id) : undefined
        }
      />
    </>
  )
}

function AgendaRow({ schedule, onEdit }: { schedule: Schedule; onEdit: () => void }) {
  return (
    <Card style={styles.row}>
      <Txt variant="labelMd" color={colors.inkSoft} tabular style={styles.time}>
        {schedule.isAllDay ? '종일' : format(new Date(schedule.startDatetime), 'HH:mm')}
      </Txt>
      <View style={styles.rowText}>
        <Txt variant="titleMd">{schedule.title}</Txt>
        {schedule.locationData?.name && (
          <View style={styles.location}>
            <Icon name="location_on" size={13} color={colors.inkSoft} />
            <Txt variant="bodySm" color={colors.inkSoft} style={styles.rowText}>
              {schedule.locationData.name}
            </Txt>
          </View>
        )}
      </View>
      <IconButton
        icon="more_horiz"
        label={`${schedule.title} 수정 및 더보기`}
        iconSize={17}
        color={colors.inkSoft}
        onPress={onEdit}
        style={styles.more}
      />
    </Card>
  )
}

const styles = StyleSheet.create({
  month: { padding: space.lg },
  agenda: { gap: space.sm, paddingTop: space.xs },
  agendaHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
    marginBottom: space.xs,
  },
  agendaTitle: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  row: { flexDirection: 'row', padding: space.lg },
  time: { width: 48, lineHeight: 22 },
  rowText: { flex: 1, gap: space.xs },
  location: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  more: { alignSelf: 'center' },
})
