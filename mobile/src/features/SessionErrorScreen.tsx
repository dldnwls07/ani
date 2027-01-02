import { StyleSheet, View } from 'react-native'
import { useSignOut } from '@/hooks/useSessionActions'
import { Button, Notice } from '../ui/primitives'
import { space } from '../ui/theme'
import { EntryScreen } from './EntryScreen'

interface SessionErrorScreenProps {
  message: string
  isRetrying: boolean
  onRetry: () => void
}

/** The saved session could not be read, so nobody knows yet whether to show the app or the sign-in. */
export function SessionErrorScreen({ message, isRetrying, onRetry }: SessionErrorScreenProps) {
  const { signingOut, error, signOut } = useSignOut()
  return (
    <EntryScreen title="다시 연결하기" subtitle="저장된 내용은 그대로 있어요">
      <View style={styles.actions}>
        <Notice message={error ?? message} />
        <Button label="다시 시도" loading={isRetrying} disabled={signingOut} onPress={onRetry} />
        <Button
          kind="outline"
          label="로그아웃"
          loading={signingOut}
          disabled={isRetrying}
          onPress={() => void signOut()}
        />
      </View>
    </EntryScreen>
  )
}

const styles = StyleSheet.create({
  actions: { gap: space.lg },
})
