import { ReactNode } from 'react'
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { colors, MAX_CONTENT_WIDTH, space } from './theme'

interface ScreenProps {
  header: ReactNode
  children: ReactNode
  /** Gives the children the rest of the page. They scroll on their own. */
  isFixed?: boolean
  /** Stays below the scrolling content and moves up with the keyboard. */
  footer?: ReactNode
}

/** Scrolling page with a fixed top bar, limited to the phone column on wide windows. */
export function Screen({ header, children, isFixed = false, footer }: ScreenProps) {
  const insets = useSafeAreaInsets()

  return (
    <KeyboardAvoidingView
      // Android already shrinks the page for the keyboard. Adjusting twice hides the footer.
      enabled={footer !== undefined && Platform.OS === 'ios'}
      behavior="padding"
      style={styles.screen}
    >
      <View style={[styles.column, styles.header, { paddingTop: insets.top + space.xl }]}>
        {header}
      </View>
      {isFixed ? (
        <View style={[styles.column, styles.fixed]}>{children}</View>
      ) : (
        <ScrollView
          style={styles.scroll}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={[styles.column, styles.content]}
        >
          {children}
        </ScrollView>
      )}
      {footer}
    </KeyboardAvoidingView>
  )
}

/** Actions that stay in reach while the page scrolls. Goes into the `footer` of a Screen. */
export function ScreenFooter({ children }: { children: ReactNode }) {
  return (
    <View style={styles.footer}>
      <View style={[styles.column, styles.actions]}>{children}</View>
    </View>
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
  footer: { backgroundColor: colors.card, borderTopWidth: 1, borderTopColor: colors.hairline },
  // With large text the buttons go under each other instead of squeezing the main one away.
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.md,
    paddingHorizontal: space.xl,
    paddingVertical: space.md,
  },
  fixed: { flex: 1, gap: space.md, paddingHorizontal: space.xl },
  content: { gap: space.lg, paddingHorizontal: space.xl, paddingBottom: space.editorial },
})
