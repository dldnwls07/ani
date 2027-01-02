import { StyleSheet, View } from 'react-native'
import { MAX_NICKNAME_LENGTH } from '@/domain/user/entities/User'
import { useNicknameSetup } from '@/hooks/useNicknameSetup'
import { useSignOut } from '@/hooks/useSessionActions'
import { EntryScreen } from '../features/EntryScreen'
import { MapPreferenceField } from '../features/MapPreferenceField'
import { Button, Field, Notice } from '../ui/primitives'
import { space } from '../ui/theme'

/** The root layout switches screens as soon as the nickname is saved. */
export default function NicknameScreen() {
  const { nickname, setNickname, preferredMap, setPreferredMap, canSubmit, saving, error, submit } =
    useNicknameSetup()
  const { signingOut, error: signOutError, signOut } = useSignOut()

  return (
    <EntryScreen title="닉네임 정하기" subtitle="상대방에게 이 이름으로 보여요">
      <View style={styles.form}>
        <Field
          label="닉네임"
          autoFocus
          maxLength={MAX_NICKNAME_LENGTH}
          value={nickname}
          onChangeText={setNickname}
          onSubmitEditing={() => void submit()}
        />
        <MapPreferenceField value={preferredMap} onChange={setPreferredMap} />
        <Notice message={error ?? signOutError} />
        <Button
          label="계속하기"
          loading={saving}
          disabled={!canSubmit}
          onPress={() => void submit()}
        />
        <Button kind="outline" label="로그아웃" loading={signingOut} onPress={() => void signOut()} />
      </View>
    </EntryScreen>
  )
}

const styles = StyleSheet.create({
  form: { gap: space.lg },
})
