import { ReactNode, useRef } from 'react'
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ScrollViewInstance,
  StyleSheet,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { colors, MAX_CONTENT_WIDTH, space } from './theme'

interface ScreenProps {
  header: ReactNode
  children: ReactNode
  /** Stays below the scrolling content and moves up with the keyboard. */
  footer?: ReactNode
  /** Keeps the newest content in view as it grows, for conversations. */
  stickToEnd?: boolean
}

/** Scrolling page with a fixed top bar, limited to the phone column on wide windows. */
export function Screen({ header, children, footer, stickToEnd = false }: ScreenProps) {
  const insets = useSafeAreaInsets()
  const scrollRef = useRef<ScrollViewInstance>(null)
  return (
    <KeyboardAvoidingView
      // Android already shrinks the window for the keyboard. Adjusting twice hides the footer.
      enabled={footer !== undefined && Platform.OS === 'ios'}
      behavior="padding"
      style={styles.screen}
    >
      <View style={[styles.column, styles.header, { paddingTop: insets.top + space.xl }]}>
        {header}
      </View>
      <ScrollView
        ref={scrollRef}
        style={styles.scroll}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={[styles.column, styles.content]}
        onContentSizeChange={
          stickToEnd ? () => scrollRef.current?.scrollToEnd({ animated: false }) : undefined
        }
      >
        {children}
      </ScrollView>
      {footer}
    </KeyboardAvoidingView>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  scroll: { flex: 1 },
  column: { width: '100%', maxWidth: MAX_CONTENT_WIDTH, alignSelf: 'center' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.md,
    paddingHorizontal: space.xl,
    paddingBottom: space.md,
  },
  content: { gap: space.lg, paddingHorizontal: space.xl, paddingBottom: 32 },
})
