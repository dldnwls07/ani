import { StyleSheet, View } from 'react-native'
import { SCHEDULE_COLORS } from '@/domain/schedule/entities/Schedule'
import { COLOR_LABELS } from '@/hooks/scheduleLabels'
import type { ScheduleForm } from '@/hooks/useScheduleForm'
import { Icon } from '../ui/Icon'
import { colors, formRow, MIN_TOUCH_TARGET, radius, scheduleColors, space } from '../ui/theme'
import { Touchable } from '../ui/Touchable'

const SWATCH = 28

/** The dot in front of the title. */
export function ColorFields({ form }: { form: Pick<ScheduleForm, 'color' | 'toggleColor'> }) {
  return (
    <View style={[formRow, styles.row]}>
      {SCHEDULE_COLORS.map((color) => {
        const selected = color === form.color
        return (
          <Touchable
            key={color}
            accessibilityRole="button"
            accessibilityLabel={`${COLOR_LABELS[color]} 표시`}
            accessibilityState={{ selected }}
            onPress={() => form.toggleColor(color)}
            style={styles.choice}
          >
            <View style={[styles.swatch, { backgroundColor: scheduleColors[color] }]}>
              {selected && <Icon name="check" size={20} color={colors.onPrimary} />}
            </View>
          </Touchable>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  row: { paddingHorizontal: space.sm, gap: 0 },
  choice: { flex: 1, minHeight: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center' },
  swatch: {
    width: SWATCH,
    height: SWATCH,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
  },
})
