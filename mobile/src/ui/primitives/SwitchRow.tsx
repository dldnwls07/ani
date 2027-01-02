import { StyleSheet, View } from 'react-native'
import { colors, formRow, radius } from '../theme'
import { Touchable } from '../Touchable'
import { Txt } from './Txt'

export function SwitchRow({
  label,
  hint,
  value,
  borderless = false,
  onToggle,
}: {
  label: string
  hint?: string
  value: boolean
  borderless?: boolean
  onToggle: () => void
}) {
  return (
    <Touchable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ checked: value }}
      onPress={onToggle}
      style={[formRow, borderless && styles.borderless]}
    >
      <Txt variant="labelMd" style={styles.flex}>
        {label}
        {hint && (
          <Txt variant="bodySm" color={colors.inkMuted}>
            {`  ${hint}`}
          </Txt>
        )}
      </Txt>
      <View style={[styles.track, value && styles.trackOn]}>
        <View style={[styles.thumb, value && styles.thumbOn]} />
      </View>
    </Touchable>
  )
}

const styles = StyleSheet.create({
  track: {
    width: 44,
    height: 24,
    padding: 1,
    backgroundColor: colors.track,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: radius.full,
  },
  trackOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  thumb: {
    width: 20,
    height: 20,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: radius.full,
  },
  thumbOn: { transform: [{ translateX: 20 }] },
  flex: { flex: 1 },
  borderless: { borderTopWidth: 0 },
})
