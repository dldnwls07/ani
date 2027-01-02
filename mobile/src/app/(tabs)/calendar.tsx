import { useCallback } from 'react'
import { StyleSheet, View } from 'react-native'
import { useFocusEffect } from 'expo-router'
import { format } from 'date-fns'
import { ko } from 'date-fns/locale'
import { doesScheduleOverlapDay } from '@/domain/schedule/utils/scheduleDate'
import { toMonthItems } from '@/hooks/monthLayout'
import { useAnniversaries } from '@/hooks/useAnniversaries'
import { useAuthStore } from '@/hooks/useAuthStore'
import { type CalendarView, useCalendar } from '@/hooks/useCalendar'
import { useDatePlannerStore } from '@/hooks/useDatePlannerStore'
import { useScheduleForm } from '@/hooks/useScheduleForm'
import { useSchedules } from '@/hooks/useSchedules'
import { AgendaDay } from '../../features/AgendaDay'
import { MonthGrid, MonthNavigation } from '../../features/MonthGrid'
import { ScheduleSheet } from '../../features/ScheduleSheet'
import { Button, IconButton, LoadingRow, Notice, Segmented, Txt } from '../../ui/primitives'
import { Screen } from '../../ui/Screen'
import { colors, radius, space } from '../../ui/theme'

const VIEWS: { value: CalendarView; label: string }[] = [
  { value: 'month', label: '월' },
  { value: 'week', label: '주' },
  { value: 'agenda', label: '목록' },
]

export default function CalendarScreen() {
  const userId = useAuthStore((s) => s.user?.id)
  const openPlannerModal = useDatePlannerStore((s) => s.openModal)
  const calendar = useCalendar()
  const { selectedDate, view, calendarDays } = calendar
  const { schedules, error, isLoaded, retry } = useSchedules(calendar.visibleRange)
  const anniversaries = useAnniversaries()
  const form = useScheduleForm(selectedDate)

  // The partner's anniversaries are not delivered live, so they load when the screen opens.
  const { reload } = anniversaries
  useFocusEffect(useCallback(() => reload(), [reload]))

  const schedulesOn = (day: Date) => schedules.filter((s) => doesScheduleOverlapDay(s, day))
  const agendaDays =
    view === 'agenda'
      ? calendarDays.filter(
          (day) => schedulesOn(day).length > 0 || anniversaries.titlesOn(day).length > 0
        )
      : [selectedDate]
  const selectedSchedules = schedulesOn(selectedDate)
  const selectedSavedAnniversaries = anniversaries.savedOn(selectedDate)
  const selectedMilestones = anniversaries.milestonesOn(selectedDate)
  const isEmpty =
    view === 'agenda'
      ? agendaDays.length === 0
      : selectedSchedules.length + selectedSavedAnniversaries.length + selectedMilestones.length === 0

  const isWeek = view === 'week' && calendarDays.length >= 7
  const overlineLabel = isWeek
    ? format(selectedDate, 'yyyy년 M월', { locale: ko })
    : format(selectedDate, 'yyyy')
  const titleLabel = isWeek
    ? `${format(calendarDays[0], 'M.d')} – ${format(calendarDays[calendarDays.length - 1], 'M.d')}`
    : format(selectedDate, 'M월', { locale: ko })

  return (
    <>
      <Screen
        header={
          <>
            <View style={styles.masthead}>
              <Txt variant="overline" color={colors.inkMuted} tabular>
                {overlineLabel}
              </Txt>
              <Txt
                variant="editorialMonth"
                accessibilityRole="header"
                tabular
                numberOfLines={1}
                adjustsFontSizeToFit
              >
                {titleLabel}
              </Txt>
            </View>
            <View style={styles.actions}>
              <MonthNavigation calendar={calendar} />
              <IconButton
                icon="add"
                label="일정 추가"
                size={36}
                iconSize={20}
                color={colors.onPrimary}
                onPress={form.openAdd}
                style={styles.add}
              />
            </View>
          </>
        }
      >
        <Notice message={error} onRetry={retry} />
        <Notice message={anniversaries.error} onDismiss={anniversaries.clearError} />
        <Segmented label="캘린더 보기" options={VIEWS} value={view} onChange={calendar.setView} />
        {view !== 'agenda' && (
          // The grid takes the full width: the seven columns need it for titles.
          <View style={styles.grid}>
            <MonthGrid
              calendar={calendar}
              items={toMonthItems(schedules, calendarDays, anniversaries.titlesOn, userId)}
            />
          </View>
        )}
        {agendaDays.map((day) => (
          <View key={day.toISOString()} style={styles.agenda}>
            <Txt variant="titleLg" accessibilityRole="header" tabular>
              {format(day, 'M월 d일 EEEE', { locale: ko })}
            </Txt>
            <AgendaDay
              day={day}
              schedules={schedulesOn(day)}
              anniversaries={anniversaries.savedOn(day)}
              milestones={anniversaries.milestonesOn(day)}
              userId={userId}
              onEdit={form.openEdit}
              onDeleteAnniversary={anniversaries.remove}
            />
          </View>
        ))}
        {!isLoaded && isEmpty && <LoadingRow label="일정을 불러오고 있어요" />}
        {isLoaded && !error && isEmpty && (
          <View style={styles.suggest}>
            <Txt variant="bodySm" color={colors.inkMuted} style={styles.suggestText}>
              {view === 'agenda' ? '이 기간에는 아직 일정이 없어요' : '이날은 아직 비어 있어요'}
            </Txt>
            <Button
              small
              kind="soft"
              icon="explore"
              label="데이트 코스 추천받기"
              onPress={() => openPlannerModal(format(selectedDate, 'yyyy-MM-dd'))}
              style={styles.pillCta}
            />
          </View>
        )}
        {isLoaded && !error && view !== 'agenda' && !isEmpty && selectedSchedules.length === 0 && (
          <View style={styles.suggest}>
            <Txt variant="bodySm" color={colors.inkSoft} style={styles.suggestText}>
              특별한 날에 맞춘 코스를 채워 볼까요?
            </Txt>
            <Button
              small
              kind="soft"
              icon="explore"
              label="코스 추천"
              onPress={() => openPlannerModal(format(selectedDate, 'yyyy-MM-dd'))}
              style={styles.pillCta}
            />
          </View>
        )}
      </Screen>
      <ScheduleSheet
        form={form}
        anniversaryForm={anniversaries.form}
        day={selectedDate}
      />
    </>
  )
}

const styles = StyleSheet.create({
  masthead: { flexShrink: 1, gap: 2 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  add: { backgroundColor: colors.primary, borderRadius: radius.full },
  grid: {
    marginHorizontal: -space.md,
    paddingHorizontal: space.xs,
    paddingTop: space.sm,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
  },
  agenda: { gap: space.xs, paddingTop: space.xs },
  pillCta: { borderRadius: radius.full },
  suggest: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.md,
    paddingVertical: space.sm,
  },
  suggestText: { flex: 1 },
})
