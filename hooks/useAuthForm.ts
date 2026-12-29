import { useState } from 'react'
import { authUseCase } from '@/infrastructure/di/usecases'
import { refreshSessionStores } from './useSessionActions'

export type AuthMode = 'login' | 'signup'

interface AuthFormOptions {
  onAuthenticated: (hasCouple: boolean) => void
  /**
   * Native clients open the provider page themselves and return the auth code (null = cancelled).
   * Web leaves this out because the browser navigates away.
   */
  openOAuthPage?: (url: string) => Promise<string | null>
}

export function useAuthForm({ onAuthenticated, openOAuthPage }: AuthFormOptions) {
  const [mode, setMode] = useState<AuthMode>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [nickname, setNickname] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const switchMode = (next: AuthMode) => {
    setMode(next)
    setError(null)
    setNotice(null)
  }

  const enterApp = async () => {
    const session = await refreshSessionStores()
    if (session.status !== 'authenticated') {
      setError(
        (session.status === 'unauthenticated' && session.error) ||
          '프로필을 불러오지 못했습니다. 다시 시도해 주세요.'
      )
      return
    }
    onAuthenticated(session.hasCouple)
  }

  const run = async (action: () => Promise<void>) => {
    setLoading(true)
    setError(null)
    setNotice(null)
    try {
      await action()
    } catch (err) {
      setError(err instanceof Error ? err.message : '요청 처리 중 오류가 발생했습니다.')
    } finally {
      setLoading(false)
    }
  }

  const submit = () =>
    run(async () => {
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

  const signInWithGoogle = () =>
    run(async () => {
      const { data, error: oauthError } = await authUseCase.signInWithGoogle()
      if (oauthError) {
        setError(oauthError)
        return
      }
      if (!openOAuthPage || !data?.url) return

      const code = await openOAuthPage(data.url)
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
    loading,
    error,
    notice,
    submit,
    signInWithGoogle,
  }
}
