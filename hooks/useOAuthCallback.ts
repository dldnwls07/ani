import { useEffect, useRef, useState } from 'react'
import { Result } from '@/domain/shared/types'
import { authUseCase } from '@/infrastructure/di/usecases'
import { attempt } from './attempt'
import { readOAuthCode } from './useAuthForm'
import { refreshSessionStores } from './useSessionActions'

const FAILED = '로그인 처리 중 오류가 발생했습니다. 다시 시도해 주세요.'

/** Signs in with what the provider put into the address. Without a code there may be a session already. */
async function readRedirect(search: string): Promise<Result<void>> {
  const params = Object.fromEntries(new URLSearchParams(search))
  if (!params.code && !params.error) return { data: undefined, error: null }
  const code = readOAuthCode(params)
  if (code.error !== null) return code
  if (code.data === null) return { data: null, error: '로그인을 취소했습니다.' }
  return authUseCase.completeRedirect(code.data)
}

/** Finishes a web sign-in on the page the provider returns to. `onSignedIn` must be stable. */
export function useOAuthCallback(onSignedIn: (hasCouple: boolean) => void): { error: string | null } {
  const [error, setError] = useState<string | null>(null)
  // A code works once, also when React runs the effect twice.
  const startedRef = useRef(false)
  const isMountedRef = useRef(true)

  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
    }
  }, [])

  useEffect(() => {
    if (startedRef.current) return
    startedRef.current = true

    const complete = async () => {
      const redirect = await attempt(() => readRedirect(window.location.search), FAILED)
      if (!isMountedRef.current) return
      if (redirect.error !== null) {
        setError(redirect.error)
        return
      }
      const session = await refreshSessionStores(() => !isMountedRef.current)
      if (session.status === 'error') setError(session.error)
      if (session.status === 'unauthenticated') setError('로그인 세션을 확인하지 못했습니다.')
      if (session.status === 'authenticated') onSignedIn(session.hasCouple)
    }
    void complete()
  }, [onSignedIn])

  return { error }
}
