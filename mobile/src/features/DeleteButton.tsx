import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Button } from '../ui/primitives'
import { space } from '../ui/theme'

/** Asks for a second tap instead of a system dialog. */
export function DeleteButton({
  label,
  disabled,
  onDelete,
}: {
  label: string
  disabled?: boolean
  onDelete: () => Promise<void>
}) {
  const [confirming, setConfirming] = useState(false)
  const [deleting, setDeleting] = useState(false)

  if (!confirming) {
    return (
      <Button
        kind="outline"
        label={label}
        disabled={disabled}
        onPress={() => setConfirming(true)}
      />
    )
  }
  return (
    <View style={styles.confirm}>
      <Button
        kind="outline"
        label="취소"
        disabled={deleting}
        style={styles.confirmButton}
        onPress={() => setConfirming(false)}
      />
      <Button
        kind="charcoal"
        label="삭제할게요"
        loading={deleting}
        disabled={disabled}
        style={styles.confirmButton}
        onPress={() => {
          setDeleting(true)
          // Still here after a failure: the button must work again.
          void onDelete().finally(() => setDeleting(false))
        }}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  confirm: { flexDirection: 'row', gap: space.sm },
  confirmButton: { flex: 1 },
})
