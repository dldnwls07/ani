import { ReactNode } from 'react'
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Txt } from '../ui/primitives'
import { colors, MAX_CONTENT_WIDTH, space } from '../ui/theme'

/** Layout of the screens before the app proper: sign-in and couple connection. */
export function EntryScreen({
  title,
  subtitle,
  children,
}: {
  title: string
  subtitle?: string
  children: ReactNode
}) {
  const insets = useSafeAreaInsets()
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={styles.screen}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: insets.top + space.section,
            paddingBottom: insets.bottom + space.section,
          },
        ]}
      >
        <View style={styles.header}>
          <Txt variant="headlineLg" accessibilityRole="header">
            {title}
          </Txt>
          {subtitle && <Txt color={colors.inkSoft}>{subtitle}</Txt>}
        </View>
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  content: {
    width: '100%',
    maxWidth: MAX_CONTENT_WIDTH,
    alignSelf: 'center',
    gap: space.section,
    paddingHorizontal: space.xl,
  },
  header: { gap: space.xs, paddingTop: space.md },
})
