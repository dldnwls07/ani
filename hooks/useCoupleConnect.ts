import { useState } from 'react'
import { InviteCode } from '@/domain/couple/entities/Couple'
import { Result } from '@/domain/shared/types'
import { coupleUseCase } from '@/infrastructure/di/usecases'
import { attempt } from './attempt'
import { useAuthStore } from './useAuthStore'
import { refreshSessionStores } from './useSessionActions'

interface CoupleConnectOptions {
  copyText: (text: string) => Promise<unknown>
  /** Web navigates here. The mobile root layout switches screens by itself. */
  onConnected?: () => void
}

/** Invite code creation and matching shared by the onboarding screens. */
export function useCoupleConnect({ copyText, onConnected }: CoupleConnectOptions) {
  const userId = useAuthStore((s) => s.user?.id)
  const [inviteCode, setInviteCode] = useState('')
  const [generatedCode, setGeneratedCode] = useState('')
  const [connectionDate, setConnectionDate] = useState('')
  const [copied, setCopied] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  /** Runs a step and shows why it failed. */
  const run = async (failure: string, step: () => Promise<Result<void>>) => {
    setLoading(true)
    setError(null)
    const { error: stepError } = await attempt(step, failure)
    setError(stepError)
    setLoading(false)
  }

  const createCode = () =>
    run('초대 코드 생성 중 오류가 발생했습니다.', async () => {
      if (!userId) return { data: null, error: '로그인이 필요합니다.' }
      const created = await coupleUseCase.createCouple(userId, connectionDate)
      if (created.error !== null) return created
      setGeneratedCode(created.data.inviteCode)
      return { data: undefined, error: null }
    })

  const copyCode = async () => {
    try {
      await copyText(generatedCode)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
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
      const matched = await coupleUseCase.matchCouple(inviteCode)
      if (matched.error !== null) return matched
      return enterIfConnected('커플 정보를 동기화하지 못했습니다. 다시 시도해 주세요.')
    })

  return {
    inviteCode,
    setInviteCode: (value: string) => setInviteCode(value.trim().toUpperCase()),
    canJoin: InviteCode.isValid(inviteCode) && !loading,
    canCreate: connectionDate !== '',
    generatedCode,
    connectionDate,
    setConnectionDate,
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
