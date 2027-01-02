import { StyleSheet, View } from 'react-native'
import type { CalendarView } from '@/hooks/useCalendar'
import { Icon } from '../ui/Icon'
import { Txt } from '../ui/primitives'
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
  onClose: () => void
}

export function CalendarViewSheet({ visible, value, onSelect, onClose }: CalendarViewSheetProps) {
  const paddingBottom = useSheetBottomPadding()
  return (
    <Sheet visible={visible} onClose={onClose} title="캘린더 보기">
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel="캘린더 보기"
        style={[styles.options, { paddingBottom }]}
      >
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
    </Sheet>
  )
}

const styles = StyleSheet.create({
  options: { paddingHorizontal: space.xl },
  row: { paddingHorizontal: 0 },
})
