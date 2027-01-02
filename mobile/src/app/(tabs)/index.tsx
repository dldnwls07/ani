import { useCallback, useEffect, useState } from 'react'
import { AppState, StyleSheet, View } from 'react-native'
import { useFocusEffect } from 'expo-router'
import { format } from 'date-fns'
import { ko } from 'date-fns/locale'
import { doesScheduleOverlapDay } from '@/domain/schedule/utils/scheduleDate'
import { toMonthItems } from '@/hooks/monthLayout'
import { useAnniversaries } from '@/hooks/useAnniversaries'
import { useAuthStore } from '@/hooks/useAuthStore'
import { useCalendar } from '@/hooks/useCalendar'
import { getPlacesInOrder, useDayRoute } from '@/hooks/useDayRoute'
import { useScheduleForm } from '@/hooks/useScheduleForm'
import { useSchedules } from '@/hooks/useSchedules'
import { AgendaDay } from '../../features/AgendaDay'
import { CALENDAR_VIEWS, CalendarViewSheet } from '../../features/CalendarViewSheet'
import { MonthGrid, MonthNavigation } from '../../features/MonthGrid'
import { RouteSheet } from '../../features/RouteSheet'
import { ScheduleSheet } from '../../features/ScheduleSheet'
import { useOpenCourse } from '../../features/useOpenCourse'
import { Button, IconButton, LoadingRow, Notice, Txt } from '../../ui/primitives'
import { Icon } from '../../ui/Icon'
import { Screen } from '../../ui/Screen'
import { Touchable } from '../../ui/Touchable'
import { colors, hitSlopFor, MIN_TOUCH_TARGET, radius, space, typography } from '../../ui/theme'

export default function CalendarScreen() {
  const userId = useAuthStore((s) => s.user?.id)
  const openCourse = useOpenCourse()
  const calendar = useCalendar()
  const { selectedDate, view, calendarDays, followToday } = calendar
  const { schedules, error, isLoaded, retry } = useSchedules(calendar.visibleRange)
  const anniversaries = useAnniversaries()
  const form = useScheduleForm(selectedDate)
  const [isViewSheetOpen, setIsViewSheetOpen] = useState(false)

  // The partner's anniversaries are not delivered live, so they load when the screen opens
  // and when the app returns to it.
  const { reload } = anniversaries
  useFocusEffect(useCallback(() => reload(), [reload]))
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return
      followToday()
      reload()
    })
    return () => subscription.remove()
  }, [followToday, reload])

  const schedulesOn = (day: Date) => schedules.filter((s) => doesScheduleOverlapDay(s, day))
  const agendaDays =
    view === 'agenda'
      ? calendarDays.filter(
          (day) => schedulesOn(day).length > 0 || anniversaries.titlesOn(day).length > 0
        )
      : [selectedDate]
  const selectedSchedules = schedulesOn(selectedDate)
  const route = useDayRoute(format(selectedDate, 'yyyy-MM-dd'))
  const places = getPlacesInOrder(selectedSchedules)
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
              <Txt
                variant="overline"
                color={colors.inkMuted}
                tabular
                accessibilityRole="header"
                accessibilityLabel={
                  isWeek
                    ? `${overlineLabel}, ${titleLabel}`
                    : format(selectedDate, 'yyyy년 M월', { locale: ko })
                }
              >
                {overlineLabel}
              </Txt>
              <Touchable
                accessibilityRole="button"
                accessibilityLabel={`${titleLabel}, 보기 전환, 현재 ${CALENDAR_VIEWS[view].label} 보기`}
                accessibilityState={{ expanded: isViewSheetOpen }}
                hitSlop={hitSlopFor(MIN_TOUCH_TARGET, typography.editorialMonth.lineHeight)}
                onPress={() => setIsViewSheetOpen(true)}
                style={styles.viewSwitch}
              >
                <Txt
                  variant="editorialMonth"
                  tabular
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  style={styles.title}
                >
                  {titleLabel}
                </Txt>
                <View style={styles.chevron}>
                  <Icon name="chevron_right" size={20} color={colors.inkSoft} />
                </View>
              </Touchable>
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
        <Notice message={route.error} onDismiss={route.close} />
        <Notice message={anniversaries.error} onDismiss={anniversaries.clearError} />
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
            <View style={styles.dayHead}>
              <Txt variant="titleLg" accessibilityRole="header" tabular>
                {format(day, 'M월 d일 EEEE', { locale: ko })}
              </Txt>
              {view !== 'agenda' && places.length > 1 && (
                <Button
                  small
                  kind="soft"
                  label="이날 경로 보기"
                  loading={route.isLoading}
                  onPress={() => void route.open(places)}
                  style={styles.pillCta}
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
          <View style={styles.suggest}>
            <Txt variant="bodySm" color={colors.inkMuted} style={styles.suggestText}>
              {view === 'agenda' ? '이 기간에는 아직 일정이 없어요' : '이날은 아직 비어 있어요'}
            </Txt>
            <Button
              small
              kind="soft"
              icon="explore"
              label="데이트 코스 추천받기"
              onPress={() => openCourse(selectedDate)}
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
              onPress={() => openCourse(selectedDate)}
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
      <RouteSheet stops={route.stops} onClose={route.close} />
      <CalendarViewSheet
        visible={isViewSheetOpen}
        value={view}
        onSelect={calendar.setView}
        onClose={() => setIsViewSheetOpen(false)}
      />
    </>
  )
}

const styles = StyleSheet.create({
  masthead: { flexShrink: 1, gap: 2 },
  viewSwitch: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 2 },
  title: { flexShrink: 1 },
  chevron: { transform: [{ rotate: '90deg' }] },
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
  dayHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
  },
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
