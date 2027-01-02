import { ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { colors, MAX_CONTENT_WIDTH, motion, radius, space } from './theme'
import { IconButton, Txt } from './primitives'
import { SurfaceColor } from './surface'

const DRAG_START = 4
const DISMISS_DISTANCE = 120
const DISMISS_VELOCITY = 0.8

/** A long pull or a quick flick down closes the sheet. Anything less springs back. */
export function isDismissDrag(distance: number, velocity: number): boolean {
  return distance > DISMISS_DISTANCE || (distance > DRAG_START && velocity > DISMISS_VELOCITY)
}

interface SheetProps {
  visible: boolean
  onClose: () => void
  onBack?: () => void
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

function slideTo(offset: Animated.Value, toValue: number, duration: number) {
  return Animated.timing(offset, {
    toValue,
    duration,
    easing: Easing.bezier(...motion.sheetEasing),
    // The native driver can start before the modal mounts its view and leave the sheet 48pt low.
    useNativeDriver: false,
  })
}

/** The system's "reduce motion" setting. A ref, as it only matters the next time a sheet opens. */
function useReduceMotion() {
  const reduceMotion = useRef(false)
  useEffect(() => {
    const update = (isReduced: boolean) => {
      reduceMotion.current = isReduced
    }
    void AccessibilityInfo.isReduceMotionEnabled().then(update)
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', update)
    return () => subscription.remove()
  }, [])
  return reduceMotion
}

export function Sheet({
  visible,
  onClose,
  onBack,
  children,
  title,
  subtitle,
  header,
  paperTop,
  heightRatio,
}: SheetProps) {
  const insets = useSafeAreaInsets()
  const { height: windowHeight } = useWindowDimensions()
  const [offset] = useState(() => new Animated.Value(0))
  const reduceMotion = useReduceMotion()

  useEffect(() => {
    if (!visible) return
    if (reduceMotion.current) {
      // The modal still fades in.
      offset.setValue(0)
      return
    }
    offset.setValue(48)
    slideTo(offset, 0, motion.normal).start()
  }, [offset, reduceMotion, visible])

  const drag = useMemo(
    () =>
      PanResponder.create({
        // Taps still reach the close button: only a clear downward move becomes a drag.
        onMoveShouldSetPanResponder: (_event, { dx, dy }) => dy > DRAG_START && dy > Math.abs(dx),
        onPanResponderMove: (_event, { dy }) => offset.setValue(Math.max(0, dy)),
        onPanResponderRelease: (_event, { dy, vy }) => {
          if (isDismissDrag(dy, vy)) {
            slideTo(offset, windowHeight, motion.fast).start(onClose)
          } else {
            slideTo(offset, 0, motion.normal).start()
          }
        },
        onPanResponderTerminate: () => slideTo(offset, 0, motion.normal).start(),
      }),
    [offset, onClose, windowHeight]
  )

  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType="fade"
      onRequestClose={onBack ?? onClose}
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
          <View {...drag.panHandlers} style={styles.header}>
            <View style={styles.handle} />
            {header ?? (
              <View style={styles.titleRow}>
                {onBack && (
                  <IconButton
                    icon="chevron_left"
                    label="돌아가기"
                    onPress={onBack}
                    style={styles.back}
                  />
                )}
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
          {/* Context crosses a modal, so a sheet opened from a card must restate its color. */}
          <SurfaceColor value={colors.surface}>{children}</SurfaceColor>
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
  back: { backgroundColor: colors.track, borderRadius: radius.full },
  close: { backgroundColor: colors.track, borderRadius: radius.full },
})
