import { StyleSheet, View } from 'react-native'
import * as Linking from 'expo-linking'
import * as WebBrowser from 'expo-web-browser'
import { MAX_NICKNAME_LENGTH } from '@/domain/user/entities/User'
import { OAuthReturnParams, useAuthForm } from '@/hooks/useAuthForm'
import { getRuntimeConfig } from '@/infrastructure/config/runtime'
import { EntryScreen } from '../features/EntryScreen'
import { idTokenSources, SocialSignInButtons } from '../features/SocialSignIn'
import { Button, Field, Notice, Txt } from '../ui/primitives'
import { colors, MIN_TOUCH_TARGET, space } from '../ui/theme'
import { Touchable } from '../ui/Touchable'

const MIN_PASSWORD_LENGTH = 6

async function openOAuthPage(url: string): Promise<OAuthReturnParams | null> {
  const result = await WebBrowser.openAuthSessionAsync(url, getRuntimeConfig().oauthRedirectUrl)
  return result.type === 'success' ? (Linking.parse(result.url).queryParams ?? {}) : null
}

export default function LoginScreen() {
  const form = useAuthForm({
    // The root layout switches screens as soon as the session stores are filled.
    onAuthenticated: () => {},
    openOAuthPage,
    idTokenSources,
  })
  const isSignup = form.mode === 'signup'
  const canSubmit =
    form.email.includes('@') &&
    form.password.length >= MIN_PASSWORD_LENGTH &&
    (!isSignup || form.nickname.trim().length > 0)

  return (
    <EntryScreen title="우리사이" subtitle="둘만의 일정과 일상을 가볍게 정리하는 공간">
      <View style={styles.form}>
        {isSignup && (
          <Field
            label="닉네임"
            placeholder="상대방에게 보일 이름"
            maxLength={MAX_NICKNAME_LENGTH}
            value={form.nickname}
            onChangeText={form.setNickname}
          />
        )}
        <Field
          label="이메일"
          placeholder="jihoon@example.com"
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="username"
          // The next label already takes part of the space.
          suggestionRoom={20}
          autoCorrect={false}
          value={form.email}
          onChangeText={form.setEmail}
        />
        <Field
          label="비밀번호"
          icon="lock"
          placeholder={isSignup ? '6자 이상 입력하세요' : '비밀번호를 입력하세요'}
          secureTextEntry
          autoCapitalize="none"
          // "new-password" opens the iOS strong password panel, which comes up blank and without a
          // keyboard when the person arrives from another field.
          autoComplete="current-password"
          suggestionRoom={44}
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
