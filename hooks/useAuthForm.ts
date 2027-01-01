import { useState } from 'react'
import { ProviderIdToken, SocialProvider } from '@/domain/user/repositories/IAuthRepository'
import { authUseCase } from '@/infrastructure/di/usecases'
import { refreshSessionStores } from './useSessionActions'

export type AuthMode = 'login' | 'signup'

/** Query parameters the OAuth provider page returned with. */
export type OAuthReturnParams = Record<string, string | string[] | undefined>

/** Reads the auth code. Null means the person backed out on the provider page. */
export function readOAuthCode(params: OAuthReturnParams): string | null {
  if (typeof params.code === 'string') return params.code
  // Supabase adds an error_code when it refuses the sign-in itself (blocked account, sign-up off).
  const cancelled = params.error === 'access_denied' || params.error === 'user_cancelled_authorize'
  if (cancelled && !params.error_code) return null
  throw new Error('로그인하지 못했습니다. 다시 시도하거나 다른 방법으로 로그인해 주세요.')
}

interface AuthFormOptions {
  onAuthenticated: (hasCouple: boolean) => void
  /**
   * Native clients open the provider page themselves and hand back what it returned
   * (null = closed). Web leaves this out because the browser navigates away.
   */
  openOAuthPage?: (url: string) => Promise<OAuthReturnParams | null>
  /** Providers with a system dialog on this device. They skip the web page (null = cancelled). */
  idTokenSources?: Partial<Record<SocialProvider, () => Promise<ProviderIdToken | null>>>
}

export function useAuthForm({ onAuthenticated, openOAuthPage, idTokenSources }: AuthFormOptions) {
  const [mode, setMode] = useState<AuthMode>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [nickname, setNickname] = useState('')
  /** The button that was pressed, so only that one shows progress. */
  const [pending, setPending] = useState<'email' | SocialProvider | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const switchMode = (next: AuthMode) => {
    setMode(next)
    setError(null)
    setNotice(null)
  }

  const enterApp = async () => {
    const session = await refreshSessionStores()
    if (session.status === 'stale') return
    if (session.status === 'unauthenticated') {
      setError(session.error || '프로필을 불러오지 못했습니다. 다시 시도해 주세요.')
      return
    }
    onAuthenticated(session.hasCouple)
  }

  const run = async (source: 'email' | SocialProvider, action: () => Promise<void>) => {
    setPending(source)
    setError(null)
    setNotice(null)
    try {
      await action()
    } catch (err) {
      setError(err instanceof Error ? err.message : '요청 처리 중 오류가 발생했습니다.')
    } finally {
      setPending(null)
    }
  }

  const submit = () =>
    run('email', async () => {
      if (mode === 'login') {
        const { error: signInError } = await authUseCase.signIn(email, password)
        if (signInError) {
          setError(signInError)
          return
        }
        await enterApp()
        return
      }

      const { data, error: signUpError } = await authUseCase.signUp(email, password, nickname)
      if (signUpError || !data) {
        setError(signUpError ?? '회원가입에 실패했습니다.')
        return
      }

      const { data: session, error: sessionError } = await authUseCase.getSession()
      if (sessionError) {
        setError(sessionError)
        return
      }
      if (!session) {
        // Email confirmation is on: the profile is created on the first verified login.
        setNotice('인증 이메일을 보냈습니다! 이메일 확인 후 로그인해 주세요.')
        setMode('login')
        return
      }
      await enterApp()
    })

  const signInWithProvider = (provider: SocialProvider) =>
    run(provider, async () => {
      const requestIdToken = idTokenSources?.[provider]
      if (requestIdToken) {
        const credential = await requestIdToken()
        if (!credential) return
        const { error: tokenError } = await authUseCase.signInWithIdToken(credential)
        if (tokenError) {
          setError(tokenError)
          return
        }
        await enterApp()
        return
      }

      const { data, error: oauthError } = await authUseCase.signInWithProvider(provider)
      if (oauthError) {
        setError(oauthError)
        return
      }
      if (!openOAuthPage || !data?.url) return

      const returned = await openOAuthPage(data.url)
      const code = returned && readOAuthCode(returned)
      if (!code) return
      const { error: exchangeError } = await authUseCase.exchangeCodeForSession(code)
      if (exchangeError) {
        setError(exchangeError)
        return
      }
      await enterApp()
    })

  return {
    mode,
    switchMode,
    email,
    setEmail,
    password,
    setPassword,
    nickname,
    setNickname,
    loading: pending !== null,
    pending,
    error,
    notice,
    submit,
    signInWithProvider,
  }
}
