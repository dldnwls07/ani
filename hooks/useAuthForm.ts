import { useState } from 'react'
import { ProviderIdToken, SocialProvider } from '@/domain/user/repositories/IAuthRepository'
import { Result } from '@/domain/shared/types'
import { authUseCase } from '@/infrastructure/di/usecases'
import { attempt } from './attempt'
import { refreshSessionStores } from './useSessionActions'

export type AuthMode = 'login' | 'signup'

/** Query parameters the OAuth provider page returned with. */
export type OAuthReturnParams = Record<string, string | string[] | undefined>

const OAUTH_FAILED = '로그인하지 못했습니다. 다시 시도하거나 다른 방법으로 로그인해 주세요.'

/** Reads the auth code. Null means the person backed out on the provider page. */
export function readOAuthCode(params: OAuthReturnParams): Result<string | null> {
  if (typeof params.code === 'string') return { data: params.code, error: null }
  // Supabase adds an error_code when it refuses the sign-in itself (blocked account, sign-up off).
  const cancelled = params.error === 'access_denied' || params.error === 'user_cancelled_authorize'
  return cancelled && !params.error_code
    ? { data: null, error: null }
    : { data: null, error: OAUTH_FAILED }
}

interface AuthFormOptions {
  /** Web navigates here. The mobile root layout switches screens by itself. */
  onAuthenticated?: (hasCouple: boolean) => void
  /**
   * Native clients open the provider page themselves and hand back what it returned
   * (null = closed). Web leaves this out because the browser navigates away.
   */
  openOAuthPage?: (url: string) => Promise<OAuthReturnParams | null>
  /** Providers with a system dialog on this device. They skip the web page (null = cancelled). */
  idTokenSources?: Partial<Record<SocialProvider, () => Promise<Result<ProviderIdToken | null>>>>
}

/** Nothing left to do here: the person left the sign-in, or the browser moves on by itself. */
const STAY: Result<void> = { data: undefined, error: null }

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

  const enterApp = async (): Promise<Result<void>> => {
    const session = await refreshSessionStores()
    if (session.status === 'error') return { data: null, error: session.error }
    if (session.status === 'unauthenticated') {
      return { data: null, error: '프로필을 불러오지 못했습니다. 다시 시도해 주세요.' }
    }
    if (session.status === 'authenticated') onAuthenticated?.(session.hasCouple)
    return STAY
  }

  const run = async (source: 'email' | SocialProvider, action: () => Promise<Result<void>>) => {
    setPending(source)
    setError(null)
    setNotice(null)
    const { error: actionError } = await attempt(action, '요청 처리 중 오류가 발생했습니다.')
    setError(actionError)
    setPending(null)
  }

  const submit = () =>
    run('email', async () => {
      if (mode === 'login') {
        const signedIn = await authUseCase.signIn(email, password)
        return signedIn.error !== null ? signedIn : enterApp()
      }

      const signedUp = await authUseCase.signUp(email, password, nickname)
      if (signedUp.error !== null) return signedUp
      const session = await authUseCase.getSession()
      if (session.error !== null) return session
      if (session.data) return enterApp()

      // Email confirmation is on: the profile is created on the first verified login.
      setNotice('인증 이메일을 보냈습니다! 이메일 확인 후 로그인해 주세요.')
      setMode('login')
      return STAY
    })

  const signInWithProvider = (provider: SocialProvider) =>
    run(provider, async () => {
      const requestIdToken = idTokenSources?.[provider]
      if (requestIdToken) {
        const credential = await requestIdToken()
        if (credential.error !== null) return credential
        if (!credential.data) return STAY
        const signedIn = await authUseCase.signInWithIdToken(credential.data)
        return signedIn.error !== null ? signedIn : enterApp()
      }

      const page = await authUseCase.signInWithProvider(provider)
      if (page.error !== null) return page
      if (!openOAuthPage || !page.data.url) return STAY

      const returned = await openOAuthPage(page.data.url)
      if (!returned) return STAY
      const code = readOAuthCode(returned)
      if (code.error !== null) return code
      if (code.data === null) return STAY
      const exchanged = await authUseCase.exchangeCodeForSession(code.data)
      return exchanged.error !== null ? exchanged : enterApp()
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
