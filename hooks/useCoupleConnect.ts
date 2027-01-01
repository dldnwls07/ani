import { useState } from 'react'
import { coupleUseCase } from '@/infrastructure/di/usecases'
import { useAuthStore } from './useAuthStore'
import { refreshSessionStores } from './useSessionActions'

interface CoupleConnectOptions {
  copyText: (text: string) => Promise<unknown>
  onConnected: () => void
}

/** Invite code creation and matching shared by the onboarding screens. */
export function useCoupleConnect({ copyText, onConnected }: CoupleConnectOptions) {
  const user = useAuthStore((s) => s.user)
  const [inviteCode, setInviteCode] = useState('')
  const [generatedCode, setGeneratedCode] = useState('')
  const [connectionDate, setConnectionDate] = useState('')
  const [copied, setCopied] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const run = async (fallbackMessage: string, action: () => Promise<void>) => {
    setLoading(true)
    setError(null)
    try {
      await action()
    } catch (err) {
      setError(err instanceof Error ? err.message : fallbackMessage)
    } finally {
      setLoading(false)
    }
  }

  const createCode = () =>
    run('초대 코드 생성 중 오류가 발생했습니다.', async () => {
      if (!user) {
        setError('로그인이 필요합니다.')
        return
      }
      const { data, error: createError } = await coupleUseCase.createCouple(
        user.id,
        connectionDate || undefined
      )
      if (createError || !data) {
        setError(createError ?? '초대 코드 생성에 실패했습니다.')
        return
      }
      setGeneratedCode(data.inviteCode)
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

  const enterIfConnected = async (notConnectedMessage: string) => {
    const session = await refreshSessionStores()
    if (session.status !== 'authenticated' || !session.hasCouple) {
      setError(
        (session.status === 'unauthenticated' && session.error) ||
          notConnectedMessage
      )
      return
    }
    onConnected()
  }

  const joinWithCode = () =>
    run('커플 연결 중 오류가 발생했습니다.', async () => {
      const { error: matchError } = await coupleUseCase.matchCouple(inviteCode)
      if (matchError) {
        setError(matchError)
        return
      }
      await enterIfConnected('커플 정보를 동기화하지 못했습니다. 다시 시도해 주세요.')
    })

  return {
    inviteCode,
    setInviteCode: (value: string) => setInviteCode(value.trim().toUpperCase()),
    canJoin: inviteCode.length === 6 && !loading,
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
