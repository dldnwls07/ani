import { useState } from 'react'
import { sessionBootstrapUseCase } from '@/infrastructure/di/usecases'
import { useAuthStore } from './useAuthStore'
import { discardPendingRefreshes } from './useSessionActions'

/** The step after a social sign-up. Saving clears `needsNickname`, which opens the next screen. */
export function useNicknameSetup() {
  const user = useAuthStore((s) => s.user)
  const [nickname, setNickname] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const canSubmit = nickname.trim().length > 0 && !saving

  const submit = async () => {
    if (!user || !canSubmit) return
    setSaving(true)
    setError(null)
    try {
      const { data, error: saveError } = await sessionBootstrapUseCase.chooseNickname(
        user.id,
        nickname
      )
      if (saveError || !data) {
        setError('닉네임을 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.')
        return
      }
      discardPendingRefreshes()
      const store = useAuthStore.getState()
      store.setUser({ ...(store.user ?? user), nickname: data })
      store.setNeedsNickname(false)
    } catch {
      setError('닉네임을 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.')
    } finally {
      setSaving(false)
    }
  }

  return { nickname, setNickname, canSubmit, saving, error, submit }
}
