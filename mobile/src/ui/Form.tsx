import { ReactNode } from 'react'
import { ScrollView, StyleSheet, TextInput, TextInputProps, View } from 'react-native'
import { Txt } from './primitives'
import { useSheetBottomPadding } from './Sheet'
import { colors, formRow, radius, space, typography } from './theme'

/** The body of a sheet that collects input. The footer stays in reach while the fields scroll. */
export function SheetForm({ children, footer }: { children: ReactNode; footer: ReactNode }) {
  const paddingBottom = useSheetBottomPadding(space.md)
  return (
    <>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={styles.content}
      >
        {children}
      </ScrollView>
      <View style={[styles.footer, { paddingBottom }]}>{footer}</View>
    </>
  )
}

/** Rows that belong together, on one sheet of paper. */
export function FormGroup({ children }: { children: ReactNode }) {
  return (
    <View style={styles.group}>
      <View style={styles.rows}>{children}</View>
    </View>
  )
}

/** A name on the left and its control on the right. */
export function FormRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={formRow}>
      <Txt variant="labelMd" style={styles.label}>
        {label}
      </Txt>
      <View style={styles.control}>{children}</View>
    </View>
  )
}

interface FormInputProps extends Omit<TextInputProps, 'style'> {
  label: string
}

/** The name of the thing being made. It leads the form, so it is larger and needs no label. */
export function FormTitleInput({ label, ...input }: FormInputProps) {
  return <PlainInput label={label} placeholder={label} {...input} large />
}

export function FormTextRow({ label, ...input }: FormInputProps) {
  return (
    <FormRow label={label}>
      <PlainInput label={label} {...input} />
    </FormRow>
  )
}

function PlainInput({ label, large, ...input }: FormInputProps & { large?: boolean }) {
  return (
    <TextInput
      accessibilityLabel={label}
      autoComplete="off"
      placeholderTextColor={colors.inkMuted}
      selectionColor={colors.primary}
      {...input}
      style={large ? [styles.input, styles.title] : styles.input}
    />
  )
}

const styles = StyleSheet.create({
  content: { gap: space.md, padding: space.xl },
  footer: {
    gap: space.sm,
    paddingTop: space.md,
    paddingHorizontal: space.xl,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
  },
  group: { backgroundColor: colors.card, borderRadius: radius.lg, overflow: 'hidden' },
  // Every row draws the line above itself. This hides the first one.
  rows: { marginTop: -1 },
  label: { minWidth: 56 },
  control: { flex: 1, flexDirection: 'row', justifyContent: 'flex-end', gap: space.sm },
  input: {
    ...typography.bodyMd,
    // A line height on TextInput shifts the text off-centre on iOS.
    lineHeight: undefined,
    flex: 1,
    minHeight: formRow.minHeight,
    paddingVertical: space.md,
    color: colors.ink,
  },
  title: {
    ...typography.titleLg,
    lineHeight: undefined,
    minHeight: 56,
    paddingHorizontal: space.lg,
  },
})
