import { useEffect, useState } from 'react'
import { ActivityIndicator, StyleSheet, View } from 'react-native'
import { Icon } from '../Icon'
import { colors, radius, space } from '../theme'
import { Button, IconButton } from './Button'
import { Txt } from './Txt'

export function Notice({
  message,
  tone = 'error',
  onDismiss,
  onRetry,
  action,
}: {
  message: string | null
  tone?: 'error' | 'success'
  onDismiss?: () => void
  onRetry?: () => void
  /** Another way out than trying again. */
  action?: { label: string; onPress: () => void }
}) {
  if (!message) return null
  const isError = tone === 'error'
  const color = isError ? colors.onPrimaryTint : colors.onSuccessTint
  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[
        styles.notice,
        { backgroundColor: isError ? colors.primaryTint : colors.successTint },
      ]}
    >
      <Icon name={isError ? 'error' : 'check'} size={16} color={color} />
      <Txt variant="bodySm" color={color} style={styles.flex}>
        {message}
      </Txt>
      {onRetry && <Button small kind="outline" label="다시 시도" onPress={onRetry} />}
      {action && <Button small kind="outline" {...action} />}
      {onDismiss && (
        <IconButton icon="close" label="알림 닫기" size={24} color={color} onPress={onDismiss} />
      )}
    </View>
  )
}

/** Stays empty at first: most loads finish before a spinner would be worth a flash. */
export function LoadingRow({ label }: { label: string }) {
  const [isShown, setIsShown] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setIsShown(true), 300)
    return () => clearTimeout(timer)
  }, [])
  return (
    <View accessibilityLiveRegion="polite" style={styles.loadingRow}>
      {isShown && (
        <>
          <ActivityIndicator size="small" color={colors.inkSoft} />
          <Txt variant="bodySm" color={colors.inkSoft}>
            {label}
          </Txt>
        </>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  loadingRow: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
  },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radius.md,
  },
})
