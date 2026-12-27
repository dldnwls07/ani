import { useEffect } from 'react'
import { useAuthStore } from './useAuthStore'
import { useCoupleStore } from './useCoupleStore'
import { supabaseBrowser } from '@/infrastructure/supabase/client'

interface ProfileRealtimeRow {
  status_message?: string | null
  status_updated_at?: string | null
  nickname?: string | null
  avatar_url?: string | null
}

/**
 * Subscribes to partner profile updates and couple realtime broadcasts.
 */
export function useRealtimeSync() {
  const userId = useAuthStore((s) => s.user?.id)
  const coupleId = useCoupleStore((s) => s.couple?.id)
  const partnerId = useCoupleStore((s) => s.partner?.id)
  const setPartner = useCoupleStore((s) => s.setPartner)

  useEffect(() => {
    if (!userId || !coupleId || !partnerId) return

    const channel = supabaseBrowser.channel(`couple-realtime-${coupleId}`)

    channel.on(
      'postgres_changes',
      {
        event: 'UPDATE',
        schema: 'public',
        table: 'profiles',
        filter: `id=eq.${partnerId}`,
      },
      (payload: { new?: ProfileRealtimeRow }) => {
        const updated = payload.new
        const currentPartner = useCoupleStore.getState().partner
        if (updated && currentPartner) {
          setPartner({
            ...currentPartner,
            statusMessage:
              updated.status_message !== undefined
                ? updated.status_message ?? '온라인'
                : currentPartner.statusMessage,
            statusUpdatedAt:
              updated.status_updated_at !== undefined
                ? updated.status_updated_at ?? currentPartner.statusUpdatedAt
                : currentPartner.statusUpdatedAt,
            nickname:
              updated.nickname !== undefined
                ? updated.nickname ?? currentPartner.nickname
                : currentPartner.nickname,
            avatarUrl:
              'avatar_url' in updated
                ? updated.avatar_url ?? undefined
                : currentPartner.avatarUrl,
          })
        }
      }
    )

    channel.on('broadcast', { event: 'interaction' }, ({ payload }) => {
      if (payload?.senderId === userId) return

      if (payload?.type === 'poke') {
        window.dispatchEvent(new CustomEvent('partner-poke'))
      } else if (payload?.type === 'heart') {
        window.dispatchEvent(new CustomEvent('partner-heart'))
      }
    })

    channel.subscribe()

    return () => {
      supabaseBrowser.removeChannel(channel)
    }
  }, [userId, coupleId, partnerId, setPartner])
}
