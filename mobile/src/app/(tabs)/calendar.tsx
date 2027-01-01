import { useCallback } from 'react'
import { StyleSheet, View } from 'react-native'
import { useFocusEffect } from 'expo-router'
import { format } from 'date-fns'
import { ko } from 'date-fns/locale'
import { doesScheduleOverlapDay } from '@/domain/schedule/utils/scheduleDate'
import { getScheduleOwner } from '@/hooks/scheduleLabels'
import { useAnniversaries } from '@/hooks/useAnniversaries'
import { useAuthStore } from '@/hooks/useAuthStore'
import { type CalendarView, useCalendar } from '@/hooks/useCalendar'
import { useDatePlannerStore } from '@/hooks/useDatePlannerStore'
import { useScheduleForm } from '@/hooks/useScheduleForm'
import { useSchedules } from '@/hooks/useSchedules'
import { AgendaDay } from '../../features/AgendaDay'
import { MonthGrid, MonthNavigation } from '../../features/MonthGrid'
import { ScheduleSheet } from '../../features/ScheduleSheet'
import { Icon } from '../../ui/Icon'
import { Button, Card, LoadingRow, Notice, Segmented, Txt } from '../../ui/primitives'
import { Screen } from '../../ui/Screen'
import { colors, ownerColors, radius, space } from '../../ui/theme'

const VIEWS: { value: CalendarView; label: string }[] = [
  { value: 'month', label: '월' },
  { value: 'week', label: '주' },
  { value: 'agenda', label: '목록' },
]

const OWNERS = ['BOTH', 'ME', 'PARTNER'] as const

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
  const scheduleColorsOn = (day: Date) => {
    const owners = new Set(schedulesOn(day).map((s) => getScheduleOwner(s, userId)))
    return OWNERS.filter((owner) => owners.has(owner)).map((owner) => ownerColors[owner])
  }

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
              <Txt variant="editorialMonth" accessibilityRole="header" tabular>
                {titleLabel}
              </Txt>
            </View>
            <MonthNavigation calendar={calendar} />
          </>
        }
      >
        <Notice message={error} onRetry={retry} />
        <Notice message={anniversaries.error} onDismiss={anniversaries.clearError} />
        <Segmented label="캘린더 보기" options={VIEWS} value={view} onChange={calendar.setView} />
        {view !== 'agenda' && (
          <Card style={styles.grid}>
            <MonthGrid
              calendar={calendar}
              anniversariesOn={anniversaries.titlesOn}
              scheduleColorsOn={scheduleColorsOn}
              showLegend
            />
          </Card>
        )}
        {view === 'agenda' && (
          <Button
            kind="primary"
            icon="add"
            label="일정 추가"
            onPress={form.openAdd}
            style={styles.pillCta}
          />
        )}
        {agendaDays.map((day) => (
          <View key={day.toISOString()} style={styles.agenda}>
            <View style={styles.agendaHeader}>
              <Txt variant="titleLg" accessibilityRole="header" tabular style={styles.agendaTitle}>
                {format(day, 'M월 d일 EEEE', { locale: ko })}
              </Txt>
              {view !== 'agenda' && (
                <Button
                  small
                  kind="primary"
                  icon="add"
                  label="일정 추가"
                  onPress={form.openAdd}
                  style={styles.addPill}
                />
              )}
            </View>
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
          <View style={styles.emptyCard}>
            <View style={styles.emptyIcon}>
              <Icon name="calendar_today" size={20} color={colors.primary} />
            </View>
            <View style={styles.emptyCopy}>
              <Txt variant="titleMd" style={styles.centerText}>
                {view === 'agenda' ? '이 기간에는 아직 일정이 없어요' : '이날은 아직 비어 있어요'}
              </Txt>
              <Txt variant="bodySm" color={colors.inkSoft} style={styles.centerText}>
                기념일이나 데이트 일정을 가볍게 남겨 보세요
              </Txt>
            </View>
            <Button
              small
              kind="charcoal"
              icon="explore"
              label="데이트 코스 추천받기"
              onPress={() => openPlannerModal(format(selectedDate, 'yyyy-MM-dd'))}
              style={styles.pillCta}
            />
          </View>
        )}
        {isLoaded && !error && view !== 'agenda' && !isEmpty && selectedSchedules.length === 0 && (
          <View style={styles.suggestCard}>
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
  masthead: { gap: 2 },
  grid: { paddingHorizontal: space.md, paddingVertical: space.lg, borderRadius: radius.xl },
  agenda: { gap: space.sm, paddingTop: space.xs },
  agendaHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
    marginBottom: space.xs,
  },
  agendaTitle: { flexShrink: 1 },
  addPill: { minHeight: 36, borderRadius: radius.full },
  pillCta: { borderRadius: radius.full },
  emptyCard: {
    alignItems: 'center',
    paddingVertical: space.editorial,
    paddingHorizontal: space.xl,
    gap: space.md,
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.hairline,
    borderRadius: radius.xl,
  },
  emptyIcon: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primaryTint,
    borderRadius: radius.full,
  },
  emptyCopy: { alignItems: 'center', gap: space.xs },
  centerText: { textAlign: 'center' },
  suggestCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.md,
    padding: space.lg,
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.lg,
  },
  suggestText: { flex: 1 },
})
