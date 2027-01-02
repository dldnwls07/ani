import { useEffect, useId } from 'react'
import { realtimeClient } from '@/infrastructure/di/usecases'
import { useAuthStore } from './useAuthStore'
import { useCoupleStore } from './useCoupleStore'

/**
 * Subscribes to partner profile status updates via realtime port.
 */
export function useRealtimeSync() {
  const userId = useAuthStore((s) => s.user?.id)
  const coupleId = useCoupleStore((s) => s.couple?.id)
  const partnerId = useCoupleStore((s) => s.partner?.id)
  const setPartner = useCoupleStore((s) => s.setPartner)

  const channelKey = useId()

  useEffect(() => {
    if (!userId || !coupleId || !partnerId) return

    return realtimeClient.subscribeToPartnerProfile({
      coupleId,
      partnerId,
      channelKey,
      onUpdate: (updated) => {
        const currentPartner = useCoupleStore.getState().partner
        if (!currentPartner) return
        setPartner({
          ...currentPartner,
          statusMessage:
            updated.statusMessage !== undefined
              ? updated.statusMessage ?? '온라인'
              : currentPartner.statusMessage,
          statusUpdatedAt:
            updated.statusUpdatedAt !== undefined
              ? updated.statusUpdatedAt ?? currentPartner.statusUpdatedAt
              : currentPartner.statusUpdatedAt,
          nickname:
            updated.nickname !== undefined
              ? updated.nickname ?? currentPartner.nickname
              : currentPartner.nickname,
          avatarUrl:
            'avatarUrl' in updated
              ? updated.avatarUrl ?? undefined
              : currentPartner.avatarUrl,
        })
      },
    })
  }, [userId, coupleId, partnerId, channelKey, setPartner])
}
