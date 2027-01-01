import { useCallback, useEffect, useRef } from 'react'
import { authUseCase } from '@/infrastructure/di/usecases'
import { useAuthStore } from './useAuthStore'
import { clearSessionStores, refreshSessionStores } from './useSessionActions'

/**
 * Restores the session into the stores on start and after auth events.
 * `isPaused` is for screens that complete the sign-in themselves (the OAuth callback).
 */
export function useSessionHydration({ isPaused = false }: { isPaused?: boolean } = {}): void {
  const isInitialized = useAuthStore((s) => s.isInitialized)
  const setInitialized = useAuthStore((s) => s.setInitialized)
  const syncSeqRef = useRef(0)
  const isPausedRef = useRef(isPaused)

  useEffect(() => {
    isPausedRef.current = isPaused
  }, [isPaused])

  const syncSession = useCallback(async () => {
    const seq = ++syncSeqRef.current
    const isStale = () => seq !== syncSeqRef.current
    try {
      const session = await refreshSessionStores(isStale)
      if (session.status === 'unauthenticated') clearSessionStores()
    } catch {
      if (!isStale()) clearSessionStores()
    } finally {
      if (!isStale()) setInitialized(true)
    }
  }, [setInitialized])

  useEffect(() => {
    if (!isPaused && !isInitialized) void syncSession()
  }, [isInitialized, isPaused, syncSession])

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
        if (isPausedRef.current) return
        if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
          void syncSession()
        }
      })
    } catch {
      // Allow graceful rendering when env vars are absent during build/test
    }

    return () => {
      syncSeqRef.current += 1
      unsubscribe?.()
    }
  }, [setInitialized, syncSession])
}
