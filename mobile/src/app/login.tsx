import { StyleSheet, View } from 'react-native'
import * as Linking from 'expo-linking'
import * as WebBrowser from 'expo-web-browser'
import { MAX_NICKNAME_LENGTH } from '@/domain/user/entities/User'
import { OAuthReturnParams, useAuthForm } from '@/hooks/useAuthForm'
import { EntryScreen } from '../features/EntryScreen'
import { MapPreferenceField } from '../features/MapPreferenceField'
import { idTokenSources, SocialSignInButtons } from '../features/SocialSignIn'
import { oauthRedirectUrl } from '../oauthRedirectUrl'
import { Button, Field, Notice, Txt } from '../ui/primitives'
import { colors, MIN_TOUCH_TARGET, space } from '../ui/theme'
import { Touchable } from '../ui/Touchable'

const MIN_PASSWORD_LENGTH = 6

async function openOAuthPage(url: string): Promise<OAuthReturnParams | null> {
  const result = await WebBrowser.openAuthSessionAsync(url, oauthRedirectUrl)
  return result.type === 'success' ? (Linking.parse(result.url).queryParams ?? {}) : null
}

/** The root layout switches screens as soon as the session stores are filled. */
export default function LoginScreen() {
  const form = useAuthForm({
    openOAuthPage,
    idTokenSources,
  })
  const isSignup = form.mode === 'signup'
  const canSubmit =
    form.email.includes('@') &&
    form.password.length >= MIN_PASSWORD_LENGTH &&
    (!isSignup || form.nickname.trim().length > 0)

  return (
    <EntryScreen title="우리사이">
      <View style={styles.form}>
        {isSignup && (
          <>
            <Field
              label="닉네임"
              placeholder="상대방에게 보일 이름"
              maxLength={MAX_NICKNAME_LENGTH}
              value={form.nickname}
              onChangeText={form.setNickname}
            />
            <MapPreferenceField value={form.preferredMap} onChange={form.setPreferredMap} />
          </>
        )}
        <Field
          label="이메일"
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="username"
          autoCorrect={false}
          value={form.email}
          onChangeText={form.setEmail}
        />
        <Field
          label={isSignup ? `비밀번호 (${MIN_PASSWORD_LENGTH}자 이상)` : '비밀번호'}
          icon="lock"
          secureTextEntry
          autoCapitalize="none"
          // "new-password" opens the iOS strong password panel, which comes up blank and without a
          // keyboard when the person arrives from another field.
          autoComplete="current-password"
          value={form.password}
          onChangeText={form.setPassword}
          onSubmitEditing={() => canSubmit && void form.submit()}
        />
        <Notice message={form.notice} tone="success" />
        <Notice message={form.error} />
        <Button
          label={isSignup ? '회원가입' : '로그인'}
          loading={form.pending === 'email'}
          disabled={!canSubmit || form.loading}
          onPress={() => void form.submit()}
        />
        <Touchable
          accessibilityRole="button"
          disabled={form.loading}
          onPress={() => form.switchMode(isSignup ? 'login' : 'signup')}
          style={styles.link}
        >
          <Txt variant="bodySm" color={colors.inkSoft}>
            {isSignup ? '이미 계정이 있나요?' : '처음이신가요?'}{' '}
            <Txt variant="labelMd" color={colors.onPrimaryTint}>
              {isSignup ? '로그인' : '회원가입'}
            </Txt>
          </Txt>
        </Touchable>
      </View>

      <View style={styles.form}>
        <View style={styles.divider}>
          <View style={styles.line} />
          <Txt variant="labelSm" color={colors.inkSoft}>
            또는
          </Txt>
          <View style={styles.line} />
        </View>
        <SocialSignInButtons
          disabled={form.loading}
          pending={form.pending}
          onPress={(provider) => void form.signInWithProvider(provider)}
        />
      </View>
    </EntryScreen>
  )
}

const styles = StyleSheet.create({
  form: { gap: space.lg },
  divider: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  line: { flex: 1, height: 1, backgroundColor: colors.hairline },
  link: { minHeight: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center' },
})
