import { StyleSheet, View } from 'react-native'
import type { CalendarView } from '@/hooks/useCalendar'
import { Icon } from '../ui/Icon'
import { Txt } from '../ui/primitives'
import { Sheet, useSheetBottomPadding } from '../ui/Sheet'
import { Touchable } from '../ui/Touchable'
import { colors, formRow, space } from '../ui/theme'

export const CALENDAR_VIEWS: Record<CalendarView, { label: string; description: string }> = {
  month: { label: '월', description: '한 달 전체' },
  week: { label: '주', description: '일주일' },
  agenda: { label: '목록', description: '날짜별 일정' },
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
          const { label, description } = CALENDAR_VIEWS[view]
          const selected = view === value
          return (
            <Touchable
              key={view}
              accessibilityRole="radio"
              accessibilityLabel={`${label}, ${description}`}
              accessibilityState={{ checked: selected }}
              onPress={() => {
                onSelect(view)
                onClose()
              }}
              style={[formRow, styles.row]}
            >
              <View style={styles.text}>
                <Txt variant="titleMd" color={selected ? colors.primary : colors.ink}>
                  {label}
                </Txt>
                <Txt variant="bodySm" color={colors.inkSoft}>
                  {description}
                </Txt>
              </View>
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
  text: { flex: 1, flexDirection: 'row', alignItems: 'baseline', gap: space.sm },
})
