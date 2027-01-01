import { useRef, useState } from 'react'
import { Pressable, ScrollView, ScrollViewInstance, StyleSheet, View } from 'react-native'
import { HALF_HOUR_OPTIONS } from '@/domain/shared/localDate'
import { Icon } from '../ui/Icon'
import { Txt } from '../ui/primitives'
import { colors, radius, space } from '../ui/theme'

const OPTION_HEIGHT = 44

interface TimeFieldsProps {
  startTime: string
  endTime: string
  onStartChange: (time: string) => void
  onEndChange: (time: string) => void
}

/** Start and end time side by side; tapping one opens the half-hour list below them. */
export function TimeFields({ startTime, endTime, onStartChange, onEndChange }: TimeFieldsProps) {
  const [openField, setOpenField] = useState<'start' | 'end' | null>(null)
  const listRef = useRef<ScrollViewInstance>(null)

  const fields = [
    { key: 'start', label: '시작 시간', value: startTime, onChange: onStartChange },
    { key: 'end', label: '종료 시간', value: endTime, onChange: onEndChange },
  ] as const
  const open = fields.find(({ key }) => key === openField)

  return (
    <View style={styles.container}>
      <View style={styles.row}>
        {fields.map((field) => {
          const expanded = field.key === openField
          return (
            <View key={field.key} style={styles.column}>
              <Txt variant="labelMd">{field.label}</Txt>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${field.label} ${field.value}`}
                accessibilityState={{ expanded }}
                onPress={() => setOpenField(expanded ? null : field.key)}
                style={[styles.value, expanded && styles.valueOpen]}
              >
                <Icon name="schedule" size={15} color={colors.inkSoft} />
                <Txt variant="labelLg" tabular>
                  {field.value}
                </Txt>
              </Pressable>
            </View>
          )
        })}
      </View>
      {open && (
        <ScrollView
          key={open.key}
          ref={listRef}
          nestedScrollEnabled
          style={styles.list}
          onLayout={() => {
            // Times that are not on a half hour (from other sources) scroll to the slot before.
            const index = HALF_HOUR_OPTIONS.filter((time) => time <= open.value).length - 1
            listRef.current?.scrollTo({ y: index * OPTION_HEIGHT, animated: false })
          }}
        >
          {HALF_HOUR_OPTIONS.map((time) => {
            const selected = time === open.value
            return (
              <Pressable
                key={time}
                accessibilityRole="button"
                accessibilityLabel={time}
                accessibilityState={{ selected }}
                onPress={() => {
                  open.onChange(time)
                  setOpenField(null)
                }}
                style={[styles.option, selected && styles.optionSelected]}
              >
                <Txt
                  variant={selected ? 'labelLg' : 'bodyMd'}
                  color={selected ? colors.onPrimaryTint : colors.ink}
                  tabular
                >
                  {time}
                </Txt>
              </Pressable>
            )
          })}
        </ScrollView>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  container: { gap: space.sm },
  row: { flexDirection: 'row', gap: space.md },
  column: { flex: 1, gap: 6 },
  value: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: space.md,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: radius.md,
  },
  valueOpen: { borderColor: colors.charcoal },
  list: {
    height: OPTION_HEIGHT * 4,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: radius.md,
  },
  option: { height: OPTION_HEIGHT, justifyContent: 'center', paddingHorizontal: space.lg },
  optionSelected: { backgroundColor: colors.primaryTint },
})
