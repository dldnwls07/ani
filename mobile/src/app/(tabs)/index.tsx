import { useEffect, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { format } from 'date-fns'
import { ko } from 'date-fns/locale'
import type { Schedule } from '@/domain/schedule/entities/Schedule'
import { AttendeeFilter, matchesAttendeeFilter } from '@/domain/schedule/utils/attendee'
import { doesScheduleOverlapDay } from '@/domain/schedule/utils/scheduleDate'
import { getHolidayName } from '@/domain/shared/holidays'
import { formatLocalDate } from '@/domain/shared/localDate'
import { refreshHolidays, useHolidayName, useHolidayStore } from '@/hooks/useHolidays'
import { getCalendarTitle } from '@/hooks/calendarTitle'
import { toMonthItems } from '@/hooks/monthLayout'
import { ATTENDEE_FILTER_LABELS } from '@/hooks/scheduleLabels'
import { useAnniversaries } from '@/hooks/useAnniversaries'
import { useAuthStore } from '@/hooks/useAuthStore'
import { useCalendar } from '@/hooks/useCalendar'
import { getPlacesInOrder, useDayRoute } from '@/hooks/useDayRoute'
import { useScheduleDraftStore } from '@/hooks/useScheduleDraftStore'
import { useScheduleForm } from '@/hooks/useScheduleForm'
import { showToast } from '@/hooks/useToast'
import { useScheduleMove } from '@/hooks/useScheduleMove'
import { useSchedules } from '@/hooks/useSchedules'
import { AgendaDay } from '../../features/AgendaDay'
import { CALENDAR_VIEWS, CalendarViewSheet } from '../../features/CalendarViewSheet'
import { MonthGrid, MonthNavigation } from '../../features/MonthGrid'
import { RouteSheet } from '../../features/RouteSheet'
import { ScheduleSearchSheet } from '../../features/ScheduleSearchSheet'
import { ScheduleSheet } from '../../features/ScheduleSheet'
import { Timetable } from '../../features/Timetable'
import { useOpenCourse } from '../../features/useOpenCourse'
import { useScreenReturn } from '../../features/useScreenReturn'
import { Button, Chip, IconButton, LoadingRow, Notice, Txt } from '../../ui/primitives'
import { Icon } from '../../ui/Icon'
import { Screen } from '../../ui/Screen'
import { Touchable } from '../../ui/Touchable'
import { colors, hitSlopFor, MIN_TOUCH_TARGET, radius, space, typography } from '../../ui/theme'

export default function CalendarScreen() {
  const userId = useAuthStore((s) => s.user?.id)
  const openCourse = useOpenCourse()
  const calendar = useCalendar()
  const { selectedDate, view, calendarDays, followToday } = calendar
  const loaded = useSchedules(calendar.visibleRange, calendar.adjacentRanges)
  const { error, isLoaded, retry } = loaded
  const { schedules: movedSchedules, move, isMoving } = useScheduleMove(loaded.schedules)
  const [attendeeFilter, setAttendeeFilter] = useState<AttendeeFilter>('ALL')
  const schedules =
    attendeeFilter === 'ALL'
      ? movedSchedules
      : movedSchedules.filter((schedule) => matchesAttendeeFilter(schedule, attendeeFilter, userId))
  const anniversaries = useAnniversaries()
  const form = useScheduleForm(selectedDate)
  const openEdit = (schedule: Schedule) => {
    if (schedule.isExternal) showToast('아이폰 달력에서 온 일정은 그 달력에서 고쳐요')
    else if (!isMoving(schedule)) form.openEdit(schedule)
  }
  const [isViewSheetOpen, setIsViewSheetOpen] = useState(false)
  const [isSearchOpen, setIsSearchOpen] = useState(false)

  const consumeScheduleDraft = () => {
    const draft = useScheduleDraftStore.getState().consumeDraft()
    if (!draft) return
    const today = new Date()
    calendar.setSelectedDate(today)
    form.openAddWithDraft(draft, today)
  }

  useEffect(() => {
    void refreshHolidays()
    consumeScheduleDraft()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- consume pending draft once on initial mount
  }, [])

  useScreenReturn(() => {
    void refreshHolidays()
    followToday()
    consumeScheduleDraft()
  })

  const schedulesOn = (day: Date) => schedules.filter((s) => doesScheduleOverlapDay(s, day))
  const agendaDays =
    view === 'agenda'
      ? calendarDays.filter(
          (day) => schedulesOn(day).length > 0 || anniversaries.titlesOn(day).length > 0
        )
      : [selectedDate]
  const selectedSchedules = schedulesOn(selectedDate)
  const route = useDayRoute(formatLocalDate(selectedDate))
  const places = getPlacesInOrder(selectedSchedules)
  const selectedSavedAnniversaries = anniversaries.savedOn(selectedDate)
  const selectedMilestones = anniversaries.milestonesOn(selectedDate)
  const isEmpty =
    view === 'agenda'
      ? agendaDays.length === 0
      : selectedSchedules.length + selectedSavedAnniversaries.length + selectedMilestones.length === 0

  const isTimetable = view === 'day' || view === 'week'
  const { overline, title } = getCalendarTitle(view, selectedDate, calendarDays, useHolidayName(selectedDate))
  const published = useHolidayStore((s) => s.published)
  const items = toMonthItems(schedules, calendarDays, anniversaries.titlesOn, userId)
  const routeButton = places.length > 1 && (
    <Button
      small
      kind="soft"
      label="이날 경로 보기"
      loading={route.isLoading}
      onPress={() => void route.open(places)}
      style={styles.pillCta}
    />
  )

  return (
    <>
      <Screen
        isFixed={isTimetable}
        header={
          <>
            <View style={styles.masthead}>
              <Txt
                variant="overline"
                color={colors.inkMuted}
                tabular
                accessibilityRole="header"
                accessibilityLabel={`${overline} ${title}`}
              >
                {overline}
              </Txt>
              <Touchable
                accessibilityRole="button"
                accessibilityLabel={`${title}, 보기 전환, 현재 ${CALENDAR_VIEWS[view]} 보기`}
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
                  {title}
                </Txt>
                <View style={styles.chevron}>
                  <Icon name="chevron_right" size={20} color={colors.inkSoft} />
                </View>
              </Touchable>
            </View>
            <View style={styles.actions}>
              <IconButton
                icon="search"
                label="일정 검색"
                size={36}
                iconSize={20}
                onPress={() => setIsSearchOpen(true)}
              />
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
        <Notice message={anniversaries.loadError} onRetry={anniversaries.reload} />
        <Notice message={anniversaries.removeError} onDismiss={anniversaries.clearRemoveError} />
        {attendeeFilter !== 'ALL' && (
          <Chip
            label={`${ATTENDEE_FILTER_LABELS[attendeeFilter]} 일정만 · 해제`}
            icon="close"
            kind="tint"
            selected
            onPress={() => setAttendeeFilter('ALL')}
            style={styles.filterChip}
          />
        )}
        {view === 'day' && routeButton && <View style={styles.dayRoute}>{routeButton}</View>}
        {isTimetable && !isLoaded && schedules.length === 0 && (
          <LoadingRow label="일정을 불러오고 있어요" />
        )}
        {isTimetable && (
          <Timetable
            key={view}
            days={calendarDays}
            schedules={schedules}
            items={items}
            isComplete={isLoaded && !error && attendeeFilter === 'ALL'}
            userId={userId}
            selectedDate={selectedDate}
            onOpen={openEdit}
            onAdd={(start) => {
              calendar.setSelectedDate(start)
              form.openAddAt(start)
            }}
            onSelectDay={(day) => {
              calendar.setSelectedDate(day)
              calendar.setView('day')
            }}
            onMove={move}
          />
        )}
        {!isTimetable && (
          <>
            {view === 'month' && (
              // The grid takes the full width: the seven columns need it for titles.
              <View style={styles.grid}>
                <MonthGrid
                  mode="bars"
                  calendar={calendar}
                  items={items}
                  onSwipePrevious={calendar.showPrevious}
                  onSwipeNext={calendar.showNext}
                />
              </View>
            )}
            {agendaDays.map((day) => (
              <View key={day.toISOString()} style={styles.agenda}>
                <View style={styles.dayHead}>
                  <View style={styles.dayTitle}>
                    <Txt variant="titleLg" accessibilityRole="header" tabular>
                      {format(day, 'M월 d일 EEEE', { locale: ko })}
                    </Txt>
                    {getHolidayName(day, published) && (
                      <Txt variant="labelMd" color={colors.onPrimaryTint}>
                        {getHolidayName(day, published)}
                      </Txt>
                    )}
                  </View>
                  {view !== 'agenda' && routeButton}
                </View>
                <AgendaDay
                  day={day}
                  schedules={schedulesOn(day)}
                  anniversaries={anniversaries.savedOn(day)}
                  milestones={anniversaries.milestonesOn(day)}
                  userId={userId}
                  onEdit={openEdit}
                  onDeleteAnniversary={anniversaries.remove}
                />
              </View>
            ))}
            {!isLoaded && isEmpty && <LoadingRow label="일정을 불러오고 있어요" />}
            {isLoaded && !error && (isEmpty || (view !== 'agenda' && selectedSchedules.length === 0)) && (
              <View style={styles.suggest}>
                {isEmpty && (
                  <Txt variant="bodySm" color={colors.inkMuted} style={styles.suggestText}>
                    {view === 'agenda' ? '이 기간에는 아직 일정이 없어요' : '이날은 아직 비어 있어요'}
                  </Txt>
                )}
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
          </>
        )}
      </Screen>
      <ScheduleSheet
        form={form}
        day={selectedDate}
        onAnniversarySaved={anniversaries.reload}
      />
      <RouteSheet stops={route.stops} onClose={route.close} />
      <ScheduleSearchSheet
        visible={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
        onSelect={(schedule) => {
          calendar.setSelectedDate(new Date(schedule.startDatetime))
          // The list has no single day to point at.
          if (view === 'agenda') calendar.setView('month')
          setIsSearchOpen(false)
        }}
      />
      <CalendarViewSheet
        visible={isViewSheetOpen}
        value={view}
        onSelect={calendar.setView}
        attendeeFilter={attendeeFilter}
        onSelectAttendeeFilter={setAttendeeFilter}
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
    // Edge to edge, not a card: cancels the screen's side padding.
    marginHorizontal: -space.xl,
    paddingHorizontal: space.xs,
    paddingTop: space.sm,
    backgroundColor: colors.card,
  },
  agenda: { gap: space.xs, paddingTop: space.xs },
  dayHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
  },
  dayTitle: { flexShrink: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: space.sm },
  pillCta: { borderRadius: radius.full },
  /** A row, so the button keeps its own width instead of stretching across the screen. */
  dayRoute: { flexDirection: 'row' },
  filterChip: { alignSelf: 'flex-start' },
  suggest: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.md,
    paddingVertical: space.sm,
  },
  suggestText: { flex: 1 },
})
