import { useCallback, useState } from 'react'
import { authUseCase, sessionBootstrapUseCase } from '@/infrastructure/di/usecases'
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
  | { status: 'unauthenticated'; error: string | null }
  | { status: 'stale' }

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
  const { data, error } = await sessionBootstrapUseCase.hydrateSession()
  if (isStale() || generation !== refreshGeneration) return { status: 'stale' }
  if (error || !data || data.status === 'unauthenticated') {
    return { status: 'unauthenticated', error }
  }
  useCoupleStore.getState().setCouple(data.couple)
  useCoupleStore.getState().setPartner(data.partner)
  useAuthStore.getState().setNeedsNickname(data.needsNickname)
  useAuthStore.getState().setUser(data.user)
  useAuthStore.getState().setInitialized(true)
  return { status: 'authenticated', hasCouple: Boolean(data.couple) }
}

/** Stays signed in when signing out fails: the saved session would come back on the next start. */
export function useSignOut() {
  const [signingOut, setSigningOut] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const signOut = useCallback(async () => {
    setSigningOut(true)
    setError(null)
    try {
      const { error: signOutError } = await authUseCase.signOut()
      if (signOutError) {
        setError('로그아웃하지 못했습니다. 네트워크 상태를 확인하고 다시 시도해 주세요.')
        return
      }
      clearSessionStores()
    } catch {
      setError('로그아웃하지 못했습니다. 잠시 후 다시 시도해 주세요.')
    } finally {
      setSigningOut(false)
    }
  }, [])

  return { signingOut, error, signOut }
}

export function useMyStatus() {
  const user = useAuthStore((s) => s.user)
  const setUser = useAuthStore((s) => s.setUser)
  const [pendingStatus, setPendingStatus] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const updateStatus = useCallback(
    async (message: string) => {
      if (!user) return
      setPendingStatus(message)
      setError(null)
      try {
        const { error: updateError } = await sessionBootstrapUseCase.updateStatus(user.id, message)
        if (updateError) {
          setError(`상태 변경에 실패했습니다: ${updateError}`)
          return
        }
        setUser({ ...user, statusMessage: message, statusUpdatedAt: new Date().toISOString() })
      } catch (err) {
        setError(err instanceof Error ? err.message : '상태 변경 중 오류가 발생했습니다.')
      } finally {
        setPendingStatus(null)
      }
    },
    [setUser, user]
  )

  return { status: user?.statusMessage, pendingStatus, error, updateStatus }
}
