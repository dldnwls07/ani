import { StyleSheet, View } from 'react-native'
import { ATTENDEE_FILTERS, AttendeeFilter } from '@/domain/schedule/utils/attendee'
import { ATTENDEE_FILTER_LABELS } from '@/hooks/scheduleLabels'
import type { CalendarView } from '@/hooks/useCalendar'
import { Icon } from '../ui/Icon'
import { Chip, Txt } from '../ui/primitives'
import { Sheet, useSheetBottomPadding } from '../ui/Sheet'
import { Touchable } from '../ui/Touchable'
import { colors, formRow, space } from '../ui/theme'

export const CALENDAR_VIEWS: Record<CalendarView, string> = {
  month: '월',
  week: '주',
  day: '일',
  agenda: '목록',
}

interface CalendarViewSheetProps {
  visible: boolean
  value: CalendarView
  onSelect: (view: CalendarView) => void
  attendeeFilter?: AttendeeFilter
  onSelectAttendeeFilter?: (filter: AttendeeFilter) => void
  onClose: () => void
}

export function CalendarViewSheet({
  visible,
  value,
  onSelect,
  attendeeFilter,
  onSelectAttendeeFilter,
  onClose,
}: CalendarViewSheetProps) {
  const paddingBottom = useSheetBottomPadding()
  return (
    <Sheet visible={visible} onClose={onClose} title="캘린더 보기">
      <View style={[styles.content, { paddingBottom }]}>
        <View accessibilityRole="radiogroup" accessibilityLabel="캘린더 보기">
          {(Object.keys(CALENDAR_VIEWS) as CalendarView[]).map((view) => {
            const label = CALENDAR_VIEWS[view]
            const selected = view === value
            return (
              <Touchable
                key={view}
                accessibilityRole="radio"
                accessibilityLabel={label}
                accessibilityState={{ checked: selected }}
                onPress={() => {
                  onSelect(view)
                  onClose()
                }}
                style={[formRow, styles.row]}
              >
                <Txt variant="titleMd" color={selected ? colors.primary : colors.ink}>
                  {label}
                </Txt>
                {selected && <Icon name="check" size={20} color={colors.primary} />}
              </Touchable>
            )
          })}
        </View>
        {attendeeFilter !== undefined && onSelectAttendeeFilter && (
          <View style={styles.filterSection}>
            <Txt variant="labelMd" color={colors.inkSoft}>
              누구 일정
            </Txt>
            <View style={styles.chips}>
              {ATTENDEE_FILTERS.map((filter) => {
                const selected = filter === attendeeFilter
                return (
                  <Chip
                    key={filter}
                    label={ATTENDEE_FILTER_LABELS[filter]}
                    kind={selected ? 'charcoal' : 'card'}
                    selected={selected}
                    onPress={() => {
                      onSelectAttendeeFilter(filter)
                      onClose()
                    }}
                  />
                )
              })}
            </View>
          </View>
        )}
      </View>
    </Sheet>
  )
}

const styles = StyleSheet.create({
  content: { gap: space.lg, paddingHorizontal: space.xl },
  row: { paddingHorizontal: 0 },
  filterSection: { gap: space.sm, paddingTop: space.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
})
