import { ReactNode, useEffect, useState } from 'react'
import {
  Animated,
  Easing,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { colors, MAX_CONTENT_WIDTH, radius, space } from './theme'
import { IconButton, Txt } from './primitives'

interface SheetProps {
  visible: boolean
  onClose: () => void
  children: ReactNode
  title?: string
  subtitle?: string
  /** Replaces the title row. */
  header?: ReactNode
  /** Covers the screen behind with paper instead of dimming it, with this row on top. */
  paperTop?: ReactNode
  /** Fixed share of the screen height. Without it the sheet fits its content. */
  heightRatio?: number
}

export function Sheet({
  visible,
  onClose,
  children,
  title,
  subtitle,
  header,
  paperTop,
  heightRatio,
}: SheetProps) {
  const insets = useSafeAreaInsets()
  const [offset] = useState(() => new Animated.Value(0))

  useEffect(() => {
    if (!visible) return
    offset.setValue(48)
    Animated.timing(offset, {
      toValue: 0,
      duration: 220,
      easing: Easing.bezier(0.2, 0, 0, 1),
      // The native driver can start before the modal mounts its view and leave the sheet 48pt low.
      useNativeDriver: false,
    }).start()
  }, [offset, visible])

  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType="fade"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={[styles.backdrop, { backgroundColor: paperTop ? colors.track : colors.scrim }]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="닫기"
          style={StyleSheet.absoluteFill}
          onPress={onClose}
        />
        {paperTop && (
          <View style={[styles.paperTop, { paddingTop: insets.top + space.xl }]}>{paperTop}</View>
        )}
        <Animated.View
          accessibilityViewIsModal
          style={[
            styles.panel,
            { marginTop: paperTop ? 0 : insets.top + space.section },
            heightRatio !== undefined && { height: `${heightRatio * 100}%` },
            { transform: [{ translateY: offset }] },
          ]}
        >
          <View style={styles.header}>
            <View style={styles.handle} />
            {header ?? (
              <View style={styles.titleRow}>
                <View style={styles.titles}>
                  <Txt variant="headlineMd" accessibilityRole="header">
                    {title}
                  </Txt>
                  {subtitle && (
                    <Txt variant="bodySm" color={colors.inkSoft}>
                      {subtitle}
                    </Txt>
                  )}
                </View>
                <IconButton icon="close" label="닫기" onPress={onClose} style={styles.close} />
              </View>
            )}
          </View>
          {children}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  )
}

/** Bottom padding for the last element of a sheet, above the home indicator or the keyboard. */
export function useSheetBottomPadding(base: number = space.xl): number {
  const insets = useSafeAreaInsets()
  const [isKeyboardOpen, setIsKeyboardOpen] = useState(false)

  useEffect(() => {
    // Android has no "will" events.
    const isIos = Platform.OS === 'ios'
    const subscriptions = [
      Keyboard.addListener(isIos ? 'keyboardWillShow' : 'keyboardDidShow', () =>
        setIsKeyboardOpen(true)
      ),
      Keyboard.addListener(isIos ? 'keyboardWillHide' : 'keyboardDidHide', () =>
        setIsKeyboardOpen(false)
      ),
    ]
    return () => subscriptions.forEach((subscription) => subscription.remove())
  }, [])

  // The keyboard already covers the home indicator.
  return isKeyboardOpen ? base : Math.max(base, insets.bottom + space.sm)
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end' },
  paperTop: {
    width: '100%',
    maxWidth: MAX_CONTENT_WIDTH,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.xl,
    paddingBottom: space.md,
  },
  panel: {
    width: '100%',
    maxWidth: MAX_CONTENT_WIDTH,
    alignSelf: 'center',
    flexShrink: 1,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: colors.hairline,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    overflow: 'hidden',
  },
  header: {
    gap: space.sm,
    paddingHorizontal: space.xl,
    paddingTop: space.md,
    paddingBottom: space.lg,
    backgroundColor: colors.card,
    borderBottomWidth: 1,
    borderBottomColor: colors.hairline,
  },
  handle: {
    width: 40,
    height: 4,
    marginBottom: space.xs,
    alignSelf: 'center',
    backgroundColor: colors.hairline,
    borderRadius: radius.full,
  },
  titleRow: { flexDirection: 'row', justifyContent: 'space-between', gap: space.md },
  titles: { flex: 1, gap: 2 },
  close: { backgroundColor: colors.track, borderRadius: radius.full },
})
