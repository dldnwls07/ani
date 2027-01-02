import { useEffect, useRef, useState } from 'react'
import { addMinutes, min, parseISO } from 'date-fns'
import { Couple, INVITE_MINUTES, InviteCode } from '@/domain/couple/entities/Couple'
import { Result } from '@/domain/shared/types'
import { coupleUseCase } from '@/infrastructure/di/usecases'
import { attempt } from './attempt'
import { useAuthStore } from './useAuthStore'
import { refreshSessionStores } from './useSessionActions'
import { showToast } from './useToast'

const INVITE_FAILED = '만들어 둔 초대 코드를 불러오지 못했습니다.'

export interface Invite {
  readonly couple: Couple
  readonly expiresAt: Date
}

interface CoupleConnectOptions {
  copyText: (text: string) => Promise<unknown>
  /** Web navigates here. The mobile root layout switches screens by itself. */
  onConnected?: () => void
}

/** Invite code creation and matching shared by the onboarding screens. */
export function useCoupleConnect({ copyText, onConnected }: CoupleConnectOptions) {
  const userId = useAuthStore((s) => s.user?.id)
  const [inviteCode, setInviteCode] = useState('')
  const [invite, setInvite] = useState<Invite | null>(null)
  const [inviteLoaded, setInviteLoaded] = useState(false)
  const [connectionDate, setConnectionDate] = useState('')
  const [copied, setCopied] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const busyRef = useRef(false)
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current)
    }
  }, [])

  // Without this, closing the app would lose a code that was already sent.
  useEffect(() => {
    if (!userId) return
    let active = true
    void attempt(() => coupleUseCase.getInvite(userId), INVITE_FAILED).then(({ data, error: loadError }) => {
      if (!active) return
      if (data) {
        const startedAt = min([parseISO(data.createdAt), new Date()])
        setInvite({ couple: data, expiresAt: addMinutes(startedAt, INVITE_MINUTES) })
        if (data.connectionDate) setConnectionDate(data.connectionDate)
      }
      setError(loadError)
      setInviteLoaded(true)
    })
    return () => {
      active = false
    }
  }, [userId])

  /** Runs a step and shows why it failed. */
  const run = async (failure: string, step: () => Promise<Result<void>>) => {
    if (busyRef.current) return
    busyRef.current = true
    setLoading(true)
    setError(null)
    try {
      const { error: stepError } = await attempt(step, failure)
      setError(stepError)
    } finally {
      busyRef.current = false
      setLoading(false)
    }
  }

  const createCode = () =>
    run('초대 코드 생성 중 오류가 발생했습니다.', async () => {
      if (!userId) return { data: null, error: '로그인이 필요합니다.' }
      if (invite) {
        // The partner may have joined with the last code just before it ran out.
        const session = await refreshSessionStores()
        if (session.status === 'error') return { data: null, error: session.error }
        if (session.status === 'authenticated' && session.hasCouple) {
          onConnected?.()
          return { data: undefined, error: null }
        }
      }
      const created = await coupleUseCase.createInvite(
        userId,
        invite?.couple.connectionDate ?? connectionDate
      )
      if (created.error !== null) return created
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current)
        copyTimerRef.current = null
      }
      // Counted from now and not from the server's time, so a wrong phone clock does not matter.
      setInvite({ couple: created.data, expiresAt: addMinutes(new Date(), INVITE_MINUTES) })
      if (created.data.connectionDate) setConnectionDate(created.data.connectionDate)
      setCopied(false)
      return { data: undefined, error: null }
    })

  const changeInviteDate = (date: string) => {
    if (!invite || date === invite.couple.connectionDate) return Promise.resolve()
    // Expired invites cannot match anyway, and recreating may have already deleted the DB row.
    if (Date.now() >= invite.expiresAt.getTime()) {
      setError(null)
      setConnectionDate(date)
      setInvite((cur) =>
        cur && cur.couple.id === invite.couple.id
          ? { ...cur, couple: { ...cur.couple, connectionDate: date } }
          : cur
      )
      return Promise.resolve()
    }
    return run('처음 만난 날을 바꾸지 못했습니다.', async () => {
      const changed = await coupleUseCase.changeConnectionDate(invite.couple.id, date)
      if (changed.error === null) {
        setConnectionDate(date)
        setInvite((cur) =>
          cur && cur.couple.id === invite.couple.id
            ? { ...cur, couple: { ...cur.couple, connectionDate: date } }
            : cur
        )
        showToast('처음 만난 날을 바꿨어요')
      }
      return changed
    })
  }

  const copyCode = async () => {
    try {
      await copyText(invite?.couple.inviteCode ?? '')
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current)
      setCopied(true)
      copyTimerRef.current = setTimeout(() => {
        copyTimerRef.current = null
        setCopied(false)
      }, 2000)
    } catch {
      setError('클립보드 복사에 실패했습니다. 코드를 직접 선택해 복사해 주세요.')
    }
  }

  const enterIfConnected = async (notConnectedMessage: string): Promise<Result<void>> => {
    const session = await refreshSessionStores()
    if (session.status === 'error') return { data: null, error: session.error }
    if (session.status !== 'authenticated' || !session.hasCouple) {
      return { data: null, error: notConnectedMessage }
    }
    onConnected?.()
    return { data: undefined, error: null }
  }

  const joinWithCode = () =>
    run('커플 연결 중 오류가 발생했습니다.', async () => {
      const matched = await coupleUseCase.matchCouple(inviteCode, connectionDate)
      if (matched.error !== null) return matched
      return enterIfConnected('커플 정보를 동기화하지 못했습니다. 다시 시도해 주세요.')
    })

  return {
    inviteCode,
    setInviteCode: (value: string) => {
      setError(null)
      setInviteCode(value.trim().toUpperCase())
    },
    canJoin: InviteCode.isValid(inviteCode) && connectionDate !== '' && !loading,
    canCreate: connectionDate !== '' && !loading,
    inviteLoaded,
    invite,
    changeInviteDate,
    connectionDate,
    setConnectionDate: (date: string) => {
      setError(null)
      setConnectionDate(date)
    },
    copied,
    loading,
    error,
    clearError: () => setError(null),
    createCode,
    copyCode,
    joinWithCode,
    checkConnection: () =>
      run('커플 연결 확인 중 오류가 발생했습니다.', () =>
        enterIfConnected('아직 상대방이 코드를 입력하지 않았어요.')
      ),
  }
}
