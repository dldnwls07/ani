import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { FormRow } from '../ui/Form'
import { Chip } from '../ui/primitives'
import { space } from '../ui/theme'
import { ValueButton } from './ScheduleRangeFields'

interface ChoiceRowProps<T> {
  label: string
  options: readonly { readonly value: T; readonly label: string }[]
  value: T
  /** What the row says, when that is more than the chosen option. */
  text?: string
  onChange: (value: T) => void
}

/** Choices few schedules need, folded behind the current one. */
export function ChoiceRow<T>({ label, options, value, text, onChange }: ChoiceRowProps<T>) {
  const [isOpen, setIsOpen] = useState(false)
  const chosen = options.find((option) => option.value === value)

  return (
    <>
      <FormRow label={label}>
        <ValueButton
          label={label}
          value={text ?? chosen?.label ?? ''}
          expanded={isOpen}
          onPress={() => setIsOpen(!isOpen)}
        />
      </FormRow>
      {isOpen && (
        <View style={styles.options}>
          {options.map((option) => (
            <Chip
              key={option.label}
              label={option.label}
              kind={option === chosen ? 'charcoal' : 'card'}
              selected={option === chosen}
              onPress={() => {
                onChange(option.value)
                setIsOpen(false)
              }}
            />
          ))}
        </View>
      )}
    </>
  )
}

const styles = StyleSheet.create({
  options: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingBottom: space.lg,
  },
})
