import { useCallback, useEffect, useRef, useState } from 'react'
import { authUseCase } from '@/infrastructure/di/usecases'
import { useAuthStore } from './useAuthStore'
import { clearSessionStores, refreshSessionStores } from './useSessionActions'

/**
 * Restores the session into the stores on start and after auth events. When that fails, the stores
 * stay as they are and `sessionError` says why.
 */
export function useSessionHydration() {
  const isInitialized = useAuthStore((s) => s.isInitialized)
  const setInitialized = useAuthStore((s) => s.setInitialized)
  const [isRetrying, setIsRetrying] = useState(false)
  const syncSeqRef = useRef(0)

  const syncSession = useCallback(async () => {
    const seq = ++syncSeqRef.current
    const session = await refreshSessionStores(() => seq !== syncSeqRef.current)
    if (session.status === 'stale') return
    if (session.status === 'unauthenticated') clearSessionStores()
    if (session.status === 'error') useAuthStore.getState().setSessionError(session.error)
    setInitialized(true)
  }, [setInitialized])

  useEffect(() => {
    if (!isInitialized) void syncSession()
  }, [isInitialized, syncSession])

  useEffect(() => {
    let unsubscribe: (() => void) | null = null
    try {
      unsubscribe = authUseCase.onAuthStateChange((event) => {
        if (event === 'SIGNED_OUT') {
          syncSeqRef.current += 1
          clearSessionStores()
          setInitialized(true)
          return
        }
        if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
          void syncSession()
        }
      })
    } catch (error) {
      // Only a missing configuration throws here. Reading the session above reports it on screen.
      console.error(error)
    }

    return () => {
      syncSeqRef.current += 1
      unsubscribe?.()
    }
  }, [setInitialized, syncSession])

  const retry = useCallback(async () => {
    setIsRetrying(true)
    await syncSession()
    setIsRetrying(false)
  }, [syncSession])

  return { retry, isRetrying }
}
