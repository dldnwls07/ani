import { useCallback, useState } from 'react'
import { authUseCase, sessionBootstrapUseCase } from '@/infrastructure/di/usecases'
import { attempt } from './attempt'
import { useAuthStore } from './useAuthStore'
import { useCoupleStore } from './useCoupleStore'
import { useDatePlannerStore } from './useDatePlannerStore'

export function clearSessionStores(): void {
  useAuthStore.getState().reset()
  useCoupleStore.getState().reset()
  useDatePlannerStore.getState().clear()
}

export type SessionRefresh =
  | { status: 'authenticated'; hasCouple: boolean }
  | { status: 'unauthenticated' }
  /** Nobody knows whether there is a session, so the stores stay as they are. */
  | { status: 'error'; error: string }
  | { status: 'stale' }

const SESSION_FAILED = '계정 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.'

let refreshGeneration = 0

/** Drops refreshes already in flight, so they cannot restore what was just changed. */
export function discardPendingRefreshes(): void {
  refreshGeneration += 1
}

/**
 * Loads the profile, couple and partner of the current session into the stores.
 * `isStale` lets a caller drop a result that a newer request has replaced.
 */
export async function refreshSessionStores(
  isStale: () => boolean = () => false
): Promise<SessionRefresh> {
  const generation = refreshGeneration
  const { data, error } = await attempt(
    () => sessionBootstrapUseCase.hydrateSession(),
    SESSION_FAILED
  )
  if (isStale() || generation !== refreshGeneration) return { status: 'stale' }
  if (error !== null) return { status: 'error', error }
  if (data.status === 'unauthenticated') return { status: 'unauthenticated' }

  useCoupleStore.getState().setCouple(data.couple)
  useCoupleStore.getState().setPartner(data.partner)
  const auth = useAuthStore.getState()
  auth.setNeedsNickname(data.needsNickname)
  auth.setUser(data.user)
  auth.setSessionError(null)
  auth.setInitialized(true)
  return { status: 'authenticated', hasCouple: data.couple !== null }
}

/** Renews the session in time while the app is in front. */
export function setSessionAutoRefresh(enabled: boolean): void {
  authUseCase.setAutoRefresh(enabled)
}

const SIGN_OUT_FAILED =
  '로그아웃하지 못했습니다. 네트워크 상태를 확인하고 다시 시도해 주세요.'

/**
 * Ends a session that cannot be read and always opens the sign-in. Even when the old session could
 * not be ended, signing in replaces it, and staying would leave no way out of the error screen.
 */
export function useSignInAgain() {
  const [leaving, setLeaving] = useState(false)

  const signInAgain = useCallback(async () => {
    setLeaving(true)
    await attempt(() => authUseCase.signOut(), SIGN_OUT_FAILED)
    discardPendingRefreshes()
    clearSessionStores()
  }, [])

  return { leaving, signInAgain }
}

/** Stays signed in when signing out fails: the saved session would come back on the next start. */
export function useSignOut() {
  const [signingOut, setSigningOut] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const signOut = useCallback(async () => {
    setSigningOut(true)
    setError(null)
    const { error: signOutError } = await attempt(() => authUseCase.signOut(), SIGN_OUT_FAILED)
    if (signOutError === null) clearSessionStores()
    else setError(SIGN_OUT_FAILED)
    setSigningOut(false)
  }, [])

  return { signingOut, error, signOut }
}

const STATUS_FAILED = '상태 변경에 실패했습니다'

export function useMyStatus() {
  const userId = useAuthStore((s) => s.user?.id)
  const status = useAuthStore((s) => s.user?.statusMessage)
  const [pendingStatus, setPendingStatus] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const updateStatus = useCallback(
    async (message: string) => {
      if (!userId) return
      setPendingStatus(message)
      setError(null)
      const { error: updateError } = await attempt(
        () => sessionBootstrapUseCase.updateStatus(userId, message),
        '잠시 후 다시 시도해 주세요.'
      )
      setPendingStatus(null)
      if (updateError !== null) {
        setError(`${STATUS_FAILED}: ${updateError}`)
        return
      }
      const { user, setUser } = useAuthStore.getState()
      if (user?.id !== userId) return
      setUser({ ...user, statusMessage: message, statusUpdatedAt: new Date().toISOString() })
    },
    [userId]
  )

  return { status, pendingStatus, error, updateStatus }
}
