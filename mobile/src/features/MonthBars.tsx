import { StyleSheet, View, type DimensionValue } from 'react-native'
import { layoutWeek, type MonthItem } from '@/hooks/monthLayout'
import { Txt } from '../ui/primitives'
import { colors, ownerMeta, radius, resolveScheduleTone } from '../ui/theme'

const MAX_LANES = 2
// Rows have a fixed height, so their text does not grow. The day list below follows the setting.
const LANE_HEIGHT = 18
const BARS_TOP = 28
const MORE_HEIGHT = 16
export const monthCellHeight = BARS_TOP + MAX_LANES * LANE_HEIGHT + MORE_HEIGHT

export const BAR_TONES = {
  ...ownerMeta,
  ANNIVERSARY: { tint: colors.primary, text: colors.onPrimary },
}

export const columnWidth = (count: number, total: number): DimensionValue => `${(count / total) * 100}%`

/** The titles of one week, drawn over its day cells. The cells name them to screen readers. */
export function MonthBars({ week, items }: {
  week: readonly Date[]
  items: readonly MonthItem[]
}) {
  const { segments, hidden } = layoutWeek(week, items, MAX_LANES)
  return (
    <View
      style={styles.layer}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {segments.map(({ item, from, to, lane }) => {
        const tone =
          item.tone === 'ANNIVERSARY'
            ? BAR_TONES.ANNIVERSARY
            : resolveScheduleTone(item.schedule?.color, item.tone)
        return (
          <View
            key={item.key}
            style={[
              styles.slot,
              {
                top: lane * LANE_HEIGHT,
                left: columnWidth(from, week.length),
                width: columnWidth(to - from + 1, week.length),
              },
            ]}
          >
            <View style={[styles.bar, { backgroundColor: tone.tint }]}>
              <Txt
                variant="labelSm"
                color={tone.text}
                numberOfLines={1}
                ellipsizeMode="clip"
                maxFontSizeMultiplier={1}
              >
                {item.title}
              </Txt>
            </View>
          </View>
        )
      })}
      {hidden.map((count, column) =>
        count > 0 ? (
          <Txt
            key={week[column].toISOString()}
            variant="labelSm"
            color={colors.inkMuted}
            maxFontSizeMultiplier={1}
            style={[styles.more, { left: columnWidth(column, week.length), width: columnWidth(1, week.length) }]}
          >
            +{count}
          </Txt>
        ) : null
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  layer: { position: 'absolute', top: BARS_TOP, left: 0, right: 0, bottom: 0, pointerEvents: 'none' },
  slot: { position: 'absolute', height: LANE_HEIGHT, paddingHorizontal: 1, paddingBottom: 2 },
  bar: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 2,
    borderRadius: radius.xs / 2,
    overflow: 'hidden',
  },
  more: { position: 'absolute', top: MAX_LANES * LANE_HEIGHT, textAlign: 'center' },
})
