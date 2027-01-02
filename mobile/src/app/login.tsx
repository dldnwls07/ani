import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import * as Linking from 'expo-linking'
import * as WebBrowser from 'expo-web-browser'
import { MAX_NICKNAME_LENGTH } from '@/domain/user/entities/User'
import { evaluatePassword } from '@/domain/user/utils/password'
import { OAuthReturnParams, useAuthForm } from '@/hooks/useAuthForm'
import { EntryScreen } from '../features/EntryScreen'
import { MapPreferenceField } from '../features/MapPreferenceField'
import { idTokenSources, SocialSignInButtons } from '../features/SocialSignIn'
import { oauthRedirectUrl } from '../oauthRedirectUrl'
import { Icon } from '../ui/Icon'
import { Button, Field, IconButton, Notice, Txt } from '../ui/primitives'
import { colors, MIN_TOUCH_TARGET, radius, space } from '../ui/theme'
import { Touchable } from '../ui/Touchable'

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
  const [showPassword, setShowPassword] = useState(false)
  const isSignup = form.mode === 'signup'
  const passwordCheck = evaluatePassword(form.password)
  const canSubmit = isSignup
    ? form.email.includes('@') && passwordCheck.isValid && form.nickname.trim().length > 0
    : form.email.includes('@') && form.password.length > 0

  const switchMode = (nextMode: 'login' | 'signup') => {
    setShowPassword(false)
    form.switchMode(nextMode)
  }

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
        <View style={styles.passwordGroup}>
          <Field
            label="비밀번호"
            secureTextEntry={!showPassword}
            autoCapitalize="none"
            // "new-password" opens the iOS strong password panel, which comes up blank and without a
            // keyboard when the person arrives from another field.
            autoComplete="current-password"
            value={form.password}
            onChangeText={form.setPassword}
            onSubmitEditing={() => canSubmit && void form.submit()}
            right={
              <IconButton
                icon={showPassword ? 'visibility_off' : 'visibility'}
                label={showPassword ? '비밀번호 숨기기' : '비밀번호 보기'}
                size={36}
                iconSize={18}
                color={colors.inkSoft}
                onPress={() => setShowPassword((prev) => !prev)}
              />
            }
          />
          {isSignup && (
            <>
              <View style={styles.rules} accessibilityLabel="비밀번호 조건">
                {passwordCheck.rules.map((rule) => (
                  <View
                    key={rule.id}
                    accessible
                    accessibilityLabel={`${rule.label}, ${rule.met ? '충족' : '미충족'}`}
                    style={styles.rule}
                  >
                    {rule.met ? (
                      <Icon name="check" size={13} color={colors.onSuccessTint} />
                    ) : (
                      <View style={styles.ruleDot} />
                    )}
                    <Txt
                      variant="labelSm"
                      color={rule.met ? colors.onSuccessTint : colors.inkSoft}
                    >
                      {rule.label}
                    </Txt>
                  </View>
                ))}
              </View>
              {passwordCheck.hasSpace && (
                <Txt variant="bodySm" color={colors.onPrimaryTint}>
                  공백은 넣을 수 없어요
                </Txt>
              )}
            </>
          )}
        </View>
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
          onPress={() => switchMode(isSignup ? 'login' : 'signup')}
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

      {/* Under the long sign-up form they would be off the screen, and Apple asks for no scrolling. */}
      {!isSignup && (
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
      )}
    </EntryScreen>
  )
}

const styles = StyleSheet.create({
  form: { gap: space.lg },
  passwordGroup: { gap: 6 },
  rules: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md, paddingTop: 2 },
  rule: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  ruleDot: {
    width: 6,
    height: 6,
    backgroundColor: colors.outline,
    borderRadius: radius.full,
  },
  divider: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  line: { flex: 1, height: 1, backgroundColor: colors.hairline },
  link: { minHeight: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center' },
})
