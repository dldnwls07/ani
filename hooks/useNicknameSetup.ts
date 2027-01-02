import { useState } from 'react'
import { sessionBootstrapUseCase } from '@/infrastructure/di/usecases'
import { attempt } from './attempt'
import { useAuthStore } from './useAuthStore'
import { discardPendingRefreshes } from './useSessionActions'

const SAVE_FAILED = '닉네임을 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.'

/** The step after a social sign-up. Saving clears `needsNickname`, which opens the next screen. */
export function useNicknameSetup() {
  const userId = useAuthStore((s) => s.user?.id)
  const [nickname, setNickname] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const canSubmit = nickname.trim().length > 0 && !saving

  const submit = async () => {
    if (!userId || !canSubmit) return
    setSaving(true)
    setError(null)
    const { data, error: saveError } = await attempt(
      () => sessionBootstrapUseCase.chooseNickname(userId, nickname),
      SAVE_FAILED
    )
    setSaving(false)
    if (saveError !== null) {
      setError(saveError)
      return
    }
    discardPendingRefreshes()
    const { user, setUser, setNeedsNickname } = useAuthStore.getState()
    if (user) setUser({ ...user, nickname: data })
    setNeedsNickname(false)
  }

  return { nickname, setNickname, canSubmit, saving, error, submit }
}
