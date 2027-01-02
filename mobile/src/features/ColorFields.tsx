import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { SCHEDULE_COLORS } from '@/domain/schedule/entities/Schedule'
import {
  getContrastIconColor,
  resolveScheduleHex,
  sameScheduleColor,
} from '@/domain/schedule/utils/scheduleColor'
import { COLOR_LABELS } from '@/hooks/scheduleLabels'
import type { ScheduleForm } from '@/hooks/useScheduleForm'
import { Icon } from '../ui/Icon'
import { colors, formRow, MIN_TOUCH_TARGET, radius, scheduleColors, space } from '../ui/theme'
import { Touchable } from '../ui/Touchable'
import { ColorPicker } from './ColorPicker'

const SWATCH = 28

/** Schedule color selector: quick preset dots + expandable free custom color picker. */
export function ColorFields({
  form,
}: {
  form: Pick<ScheduleForm, 'color' | 'toggleColor' | 'setColor' | 'title'>
}) {
  const [isCustomOpen, setIsCustomOpen] = useState(false)
  const resolvedHex = resolveScheduleHex(form.color)
  const isCustomColor =
    resolvedHex !== null && !SCHEDULE_COLORS.some((preset) => sameScheduleColor(resolvedHex, preset))

  return (
    <View>
      <View style={[formRow, styles.row]}>
        {SCHEDULE_COLORS.map((color) => {
          const selected = sameScheduleColor(form.color, color)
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
        <Touchable
          accessibilityRole="button"
          accessibilityLabel="직접 색상 고르기"
          accessibilityState={{ expanded: isCustomOpen, selected: isCustomColor }}
          onPress={() => setIsCustomOpen((open) => !open)}
          style={styles.choice}
        >
          <View
            style={[
              styles.swatch,
              styles.customSwatch,
              isCustomColor && resolvedHex && { backgroundColor: resolvedHex, borderColor: colors.ink },
            ]}
          >
            {isCustomColor && resolvedHex ? (
              <Icon name="check" size={18} color={getContrastIconColor(resolvedHex)} />
            ) : (
              <Icon name="add" size={18} color={colors.inkSoft} />
            )}
          </View>
        </Touchable>
      </View>

      {isCustomOpen && (
        <ColorPicker
          value={resolvedHex}
          previewLabel={form.title.trim() || '일정 미리보기'}
          resetLabel="기본 색"
          onChange={(hex) => form.setColor(hex)}
        />
      )}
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
  customSwatch: {
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.outline,
  },
})
