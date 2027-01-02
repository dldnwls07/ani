import { useCallback, useState } from 'react'
import type { MapProvider } from '@/domain/user/entities/User'
import {
  authUseCase,
  coupleUseCase,
  deviceCalendarUseCase,
  reminderUseCase,
  scheduleCacheUseCase,
  sessionBootstrapUseCase,
} from '@/infrastructure/di/usecases'
import { attempt } from './attempt'
import { useAuthStore } from './useAuthStore'
import { useCoupleStore } from './useCoupleStore'
import { useDatePlannerStore } from './useDatePlannerStore'
import { useReminderStore } from './useReminderStore'
import { useScheduleDraftStore } from './useScheduleDraftStore'
import { showToast } from './useToast'

async function clearPhoneCalendar(): Promise<void> {
  const { error } = await attempt(() => deviceCalendarUseCase.clear(), '')
  if (error !== null) showToast('아이폰 달력에 남은 일정을 지우지 못했어요')
}

export function clearSessionStores(): void {
  const userId = useAuthStore.getState().user?.id
  const coupleId = useCoupleStore.getState().couple?.id
  useAuthStore.getState().reset()
  useCoupleStore.getState().reset()
  useDatePlannerStore.getState().clear()
  useReminderStore.getState().reset()
  useScheduleDraftStore.getState().clear()
  void scheduleCacheUseCase?.clear(coupleId && userId ? { coupleId, userId } : undefined)
  void attempt(() => reminderUseCase.clear(), '')
  void clearPhoneCalendar()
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

const FORGET_FAILED = '기기에 남은 로그인 정보를 지우지 못했습니다. 다시 시도해 주세요.'

/**
 * Leaves a session that cannot be read and opens the sign-in, online or not. Stays when the session
 * is still on the device, because it would come back on the next start.
 */
export function useSignInAgain() {
  const [leaving, setLeaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const signInAgain = useCallback(async () => {
    setLeaving(true)
    setError(null)
    const { error: forgetError } = await attempt(() => authUseCase.forgetSession(), FORGET_FAILED)
    setError(forgetError)
    setLeaving(false)
    if (forgetError !== null) return
    discardPendingRefreshes()
    clearSessionStores()
  }, [])

  return { leaving, error, signInAgain }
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

const MAP_FAILED = '지도 설정 변경에 실패했습니다'

export function usePreferredMap() {
  const userId = useAuthStore((s) => s.user?.id)
  const preferredMap = useAuthStore((s) => s.user?.preferredMap ?? null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const updatePreferredMap = useCallback(
    async (map: MapProvider) => {
      if (!userId || saving || map === preferredMap) return
      setSaving(true)
      setError(null)
      const { error: updateError } = await attempt(
        () => sessionBootstrapUseCase.updatePreferredMap(userId, map),
        '잠시 후 다시 시도해 주세요.'
      )
      setSaving(false)
      if (updateError !== null) {
        setError(`${MAP_FAILED}: ${updateError}`)
        return
      }
      const { user, setUser } = useAuthStore.getState()
      if (user?.id !== userId) return
      setUser({ ...user, preferredMap: map })
    },
    [userId, saving, preferredMap]
  )

  return { preferredMap, saving, error, updatePreferredMap }
}

/** The couple's first day, which either partner can correct. */
export function useConnectionDate() {
  const coupleId = useCoupleStore((s) => s.couple?.id)
  const connectionDate = useCoupleStore((s) => s.couple?.connectionDate ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const changeConnectionDate = async (date: string) => {
    if (!coupleId || saving || date === connectionDate) return
    setSaving(true)
    setError(null)
    const { error: changeError } = await attempt(
      () => coupleUseCase.changeConnectionDate(coupleId, date),
      '잠시 후 다시 시도해 주세요.'
    )
    setSaving(false)
    if (changeError !== null) {
      setError(`처음 만난 날을 바꾸지 못했습니다: ${changeError}`)
      return
    }
    const { couple, setCouple } = useCoupleStore.getState()
    if (couple?.id !== coupleId) return
    setCouple({ ...couple, connectionDate: date })
    showToast('처음 만난 날을 바꿨어요')
  }

  const clearError = useCallback(() => setError(null), [])

  return { connectionDate, saving, error, changeConnectionDate, clearError }
}
