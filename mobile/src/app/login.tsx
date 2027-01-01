import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import * as Linking from 'expo-linking'
import * as WebBrowser from 'expo-web-browser'
import { OAuthReturnParams, useAuthForm } from '@/hooks/useAuthForm'
import { getRuntimeConfig } from '@/infrastructure/config/runtime'
import { EntryScreen } from '../features/EntryScreen'
import { idTokenSources, SocialSignInButtons } from '../features/SocialSignIn'
import { Button, Field, Notice, Txt } from '../ui/primitives'
import { colors, space } from '../ui/theme'

async function openOAuthPage(url: string): Promise<OAuthReturnParams | null> {
  const result = await WebBrowser.openAuthSessionAsync(url, getRuntimeConfig().oauthRedirectUrl)
  return result.type === 'success' ? (Linking.parse(result.url).queryParams ?? {}) : null
}

export default function LoginScreen() {
  const [emailOpen, setEmailOpen] = useState(false)
  const form = useAuthForm({
    // The root layout switches screens as soon as the session stores are filled.
    onAuthenticated: () => {},
    openOAuthPage,
    idTokenSources,
  })
  const canSubmit = form.email.includes('@') && form.password.length > 0

  return (
    <EntryScreen title="우리사이" subtitle="둘만의 일정과 일상을 가볍게 정리하는 공간">
      <View style={styles.form}>
        <SocialSignInButtons
          disabled={form.loading}
          onPress={(provider) => void form.signInWithProvider(provider)}
        />
        <Txt variant="bodySm" color={colors.inkSoft} style={styles.hint}>
          처음이면 계정이 바로 만들어져요
        </Txt>
        <Notice message={form.error} />
      </View>

      {emailOpen ? (
        <View style={styles.form}>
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
            placeholder="비밀번호를 입력하세요"
            secureTextEntry
            autoCapitalize="none"
            autoComplete="current-password"
            value={form.password}
            onChangeText={form.setPassword}
            onSubmitEditing={() => canSubmit && void form.submit()}
          />
          <Button
            label="로그인"
            loading={form.loading}
            disabled={!canSubmit}
            onPress={() => void form.submit()}
          />
        </View>
      ) : (
        <Button
          kind="outline"
          label="이메일로 로그인"
          disabled={form.loading}
          onPress={() => setEmailOpen(true)}
        />
      )}
    </EntryScreen>
  )
}

const styles = StyleSheet.create({
  form: { gap: space.lg },
  hint: { textAlign: 'center' },
})
