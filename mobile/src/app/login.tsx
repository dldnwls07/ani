import { StyleSheet, View } from 'react-native'
import * as Linking from 'expo-linking'
import * as WebBrowser from 'expo-web-browser'
import { AuthMode, useAuthForm } from '@/hooks/useAuthForm'
import { getRuntimeConfig } from '@/infrastructure/config/runtime'
import { EntryScreen } from '../features/EntryScreen'
import { GoogleMark } from '../ui/GoogleMark'
import { Button, Field, Notice, Segmented, Txt } from '../ui/primitives'
import { colors, space } from '../ui/theme'

const MODES: { value: AuthMode; label: string }[] = [
  { value: 'login', label: '로그인' },
  { value: 'signup', label: '회원가입' },
]
const MIN_PASSWORD_LENGTH = 6

async function openOAuthPage(url: string): Promise<string | null> {
  const result = await WebBrowser.openAuthSessionAsync(url, getRuntimeConfig().oauthRedirectUrl)
  if (result.type !== 'success') return null

  const { code, error_description: description, error } = Linking.parse(result.url).queryParams ?? {}
  if (typeof code === 'string') return code
  throw new Error(String(description ?? error ?? '로그인 응답을 확인하지 못했습니다.'))
}

export default function LoginScreen() {
  const form = useAuthForm({
    // The root layout switches screens as soon as the session stores are filled.
    onAuthenticated: () => {},
    openOAuthPage,
  })
  const isSignup = form.mode === 'signup'
  const canSubmit =
    form.email.includes('@') &&
    form.password.length >= MIN_PASSWORD_LENGTH &&
    (!isSignup || form.nickname.trim().length > 0)

  return (
    <EntryScreen title="우리사이" subtitle="둘만의 일정과 일상을 가볍게 정리하는 공간">
      <Segmented label="인증 방식" options={MODES} value={form.mode} onChange={form.switchMode} />

      <View style={styles.form}>
        {isSignup && (
          <Field
            label="닉네임"
            placeholder="상대방에게 보일 이름"
            autoComplete="nickname"
            maxLength={50}
            value={form.nickname}
            onChangeText={form.setNickname}
          />
        )}
        <Field
          label="이메일"
          placeholder="jihoon@example.com"
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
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
          autoComplete={isSignup ? 'new-password' : 'current-password'}
          value={form.password}
          onChangeText={form.setPassword}
          onSubmitEditing={() => canSubmit && void form.submit()}
        />
        <Notice message={form.notice} tone="success" />
        <Notice message={form.error} />
        <Button
          label={isSignup ? '회원가입' : '로그인'}
          loading={form.loading}
          disabled={!canSubmit}
          onPress={() => void form.submit()}
        />
      </View>

      <View style={styles.form}>
        <View style={styles.divider}>
          <View style={styles.line} />
          <Txt variant="labelSm" color={colors.inkSoft}>
            또는
          </Txt>
          <View style={styles.line} />
        </View>
        <Button
          kind="outline"
          label="Google로 계속하기"
          leading={<GoogleMark />}
          disabled={form.loading}
          onPress={() => void form.signInWithGoogle()}
        />
      </View>
    </EntryScreen>
  )
}

const styles = StyleSheet.create({
  form: { gap: space.lg },
  divider: { paddingTop: space.lg, flexDirection: 'row', alignItems: 'center', gap: space.md },
  line: { flex: 1, height: 1, backgroundColor: colors.hairline },
})
