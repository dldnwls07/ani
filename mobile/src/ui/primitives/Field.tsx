import { ReactNode } from 'react'
import { StyleProp, StyleSheet, TextInput, TextInputProps, TextStyle, View } from 'react-native'
import { Icon, IconName } from '../Icon'
import { colors, MIN_TOUCH_TARGET, radius, space, typography } from '../theme'
import { Txt } from './Txt'

/** A text input with the app's defaults. Forms style it; they do not repeat the defaults. */
export function Input({
  label,
  // Only fields that ask for it get a suggestion; iOS guesses for the others.
  autoComplete = 'off',
  ...input
}: TextInputProps & { label: string }) {
  return (
    <TextInput
      accessibilityLabel={label}
      placeholderTextColor={colors.inkMuted}
      selectionColor={colors.primary}
      {...input}
      autoComplete={autoComplete}
    />
  )
}

interface FieldProps extends TextInputProps {
  label: string
  icon?: IconName
  right?: ReactNode
  inputStyle?: StyleProp<TextStyle>
}

export function Field({
  label,
  icon,
  right,
  inputStyle,
  ...input
}: FieldProps) {
  return (
    <View style={styles.field}>
      <Txt variant="labelMd">{label}</Txt>
      <View>
        {icon && (
          <View style={styles.fieldIcon} pointerEvents="none">
            <Icon name={icon} size={15} color={colors.inkSoft} />
          </View>
        )}
        <Input
          label={label}
          {...input}
          style={[
            styles.input,
            icon && styles.inputWithIcon,
            Boolean(right) && styles.inputWithRight,
            inputStyle,
          ]}
        />
        {right && <View style={styles.fieldRight}>{right}</View>}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  fieldIcon: { position: 'absolute', left: 12, top: 0, bottom: 0, zIndex: 1, justifyContent: 'center' },
  fieldRight: { position: 'absolute', right: 4, top: 0, bottom: 0, zIndex: 1, justifyContent: 'center' },
  input: {
    ...typography.bodyMd,
    // A line height on TextInput shifts the text off-centre on iOS.
    lineHeight: undefined,
    minHeight: MIN_TOUCH_TARGET,
    color: colors.ink,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: radius.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
  },
  inputWithIcon: { paddingLeft: 40 },
  inputWithRight: { paddingRight: 48 },
})
