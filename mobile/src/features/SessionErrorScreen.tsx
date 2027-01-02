import { StyleSheet, View } from 'react-native'
import { useSignInAgain } from '@/hooks/useSessionActions'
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
  const { leaving, error, signInAgain } = useSignInAgain()
  return (
    <EntryScreen title="다시 연결하기" subtitle="저장된 내용은 그대로 있어요">
      <View style={styles.actions}>
        <Notice message={error ?? message} />
        <Button label="다시 시도" loading={isRetrying} disabled={leaving} onPress={onRetry} />
        <Button
          kind="outline"
          label="다시 로그인하기"
          loading={leaving}
          disabled={isRetrying}
          onPress={() => void signInAgain()}
        />
      </View>
    </EntryScreen>
  )
}

const styles = StyleSheet.create({
  actions: { gap: space.lg },
})
