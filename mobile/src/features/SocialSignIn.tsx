import { Result } from '@/domain/shared/types'
import * as AppleAuthentication from 'expo-apple-authentication'
import * as Crypto from 'expo-crypto'
import {
  ActivityIndicator,
  Image,
  ImageSourcePropType,
  ImageStyle,
  Platform,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import appleLogo from '@/assets/social/apple.png'
import googleLogo from '@/assets/social/google.png'
import kakaoSymbol from '@/assets/social/kakao.png'
import { ProviderIdToken, SocialProvider } from '@/domain/user/repositories/IAuthRepository'
import { MIN_TOUCH_TARGET, motion, radius, space } from '../ui/theme'
import { Touchable } from '../ui/Touchable'

const BUTTON_HEIGHT = MIN_TOUCH_TARGET

interface ProviderButton {
  provider: SocialProvider
  label: string
  logo: ImageSourcePropType
  logoStyle: ImageStyle
  background: string
  border: string
  text: string
}

// Labels, colors and artwork are fixed by each provider's button guideline, not by our theme.
const PROVIDERS: ProviderButton[] = [
  {
    provider: 'kakao',
    label: '카카오 로그인',
    logo: kakaoSymbol,
    logoStyle: { width: 19, height: 18 },
    background: '#FEE500',
    border: '#FEE500',
    text: 'rgba(0, 0, 0, 0.85)',
  },
  {
    provider: 'google',
    label: 'Google로 계속하기',
    logo: googleLogo,
    logoStyle: { width: 20, height: 20 },
    background: '#FFFFFF',
    border: '#747775',
    text: '#1F1F1F',
  },
  {
    provider: 'apple',
    label: 'Apple로 계속하기',
    logo: appleLogo,
    // Apple's file already contains the padding for a button of the same height.
    logoStyle: { width: BUTTON_HEIGHT, height: BUTTON_HEIGHT, marginRight: -space.sm },
    background: '#000000',
    border: '#000000',
    text: '#FFFFFF',
  },
]

const APPLE_FAILED =
  'Apple로 로그인하지 못했습니다. 기기의 Apple 계정 설정을 확인해 주세요.'

const isCancelled = (error: unknown) =>
  error instanceof Error && 'code' in error && error.code === 'ERR_REQUEST_CANCELED'

async function requestAppleIdToken(): Promise<Result<ProviderIdToken | null>> {
  const nonce = Crypto.randomUUID()
  try {
    const credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
      nonce: await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, nonce),
    })
    if (!credential.identityToken) throw new Error('Apple returned no identity token')
    const fullName = credential.fullName
      ? AppleAuthentication.formatFullName(credential.fullName).trim() || undefined
      : undefined
    return {
      data: { provider: 'apple', token: credential.identityToken, nonce, fullName },
      error: null,
    }
  } catch (error) {
    return isCancelled(error)
      ? { data: null, error: null }
      : { data: null, error: APPLE_FAILED }
  }
}

/** iOS has a system dialog for Apple. Everything else goes through the provider's web page. */
export const idTokenSources = Platform.OS === 'ios' ? { apple: requestAppleIdToken } : undefined

export function SocialSignInButtons({
  disabled,
  pending,
  onPress,
}: {
  disabled: boolean
  /** The provider being signed in with. */
  pending: string | null
  onPress: (provider: SocialProvider) => void
}) {
  return (
    <View style={styles.list}>
      {PROVIDERS.map(({ provider, label, logo, logoStyle, background, border, text }) =>
        provider === 'apple' && Platform.OS === 'ios' ? (
          <View
            key={provider}
            pointerEvents={disabled ? 'none' : 'auto'}
            style={disabled && styles.disabled}
          >
            <AppleAuthentication.AppleAuthenticationButton
              buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
              buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
              cornerRadius={radius.md}
              style={styles.systemButton}
              onPress={() => onPress(provider)}
            />
          </View>
        ) : (
          <Touchable
            key={provider}
            accessibilityRole="button"
            accessibilityLabel={label}
            disabled={disabled}
            busy={provider === pending}
            onPress={() => onPress(provider)}
            style={[styles.button, { backgroundColor: background, borderColor: border }]}
          >
            {provider === pending ? (
              <ActivityIndicator size="small" color={text} />
            ) : (
              <Image source={logo} alt="" style={logoStyle} resizeMode="contain" />
            )}
            <Text style={[styles.label, { color: text }]}>{label}</Text>
          </Touchable>
        )
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  list: { gap: space.md },
  button: {
    height: BUTTON_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    borderWidth: 1,
    borderRadius: radius.md,
    overflow: 'hidden',
  },
  systemButton: { width: '100%', height: BUTTON_HEIGHT },
  // The guidelines ask for the platform's own typeface.
  label: { fontSize: 15, lineHeight: 20, fontWeight: '500' },
  disabled: { opacity: motion.disabledOpacity },
})
