import { useEffect } from 'react'
import { AccessibilityInfo, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { TOAST_DURATION_MS, useToast } from '@/hooks/useToast'
import { Icon } from './Icon'
import { Txt } from './primitives'
import { colors, MAX_CONTENT_WIDTH, radius, shadows, space, TAB_BAR_HEIGHT } from './theme'

/** Short confirmation above the tab bar. Mounted once, at the root. */
export function Toast() {
  const { toast, hide } = useToast()
  const insets = useSafeAreaInsets()

  useEffect(() => {
    if (!toast) return
    AccessibilityInfo.announceForAccessibility(toast.message)
    const timer = setTimeout(hide, TOAST_DURATION_MS)
    return () => clearTimeout(timer)
  }, [toast, hide])

  if (!toast) return null
  return (
    <View
      pointerEvents="none"
      style={[styles.position, { bottom: insets.bottom + TAB_BAR_HEIGHT + space.md }]}
    >
      <View style={styles.toast}>
        <Icon name="check" size={16} color={colors.onCharcoal} />
        <Txt variant="labelLg" color={colors.onCharcoal} style={styles.text}>
          {toast.message}
        </Txt>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  position: { position: 'absolute', left: space.xl, right: space.xl, alignItems: 'center' },
  toast: {
    maxWidth: MAX_CONTENT_WIDTH,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    backgroundColor: colors.charcoal,
    borderRadius: radius.md,
    ...shadows.floating,
  },
  text: { flexShrink: 1 },
})
