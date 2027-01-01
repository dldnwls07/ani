// ============================================================
// SupabaseRealtimeClient - Supabase Realtime implementation of IRealtimeClient
// ============================================================
import {
  CoupleTableSubscription,
  IRealtimeClient,
  PartnerProfileUpdate,
} from '@/domain/shared/ports/IRealtimeClient'
import { UUID } from '@/domain/shared/types'
import { supabaseBrowser } from './client'

interface ProfileRealtimeRow {
  status_message?: string | null
  status_updated_at?: string | null
  nickname?: string | null
  avatar_url?: string | null
}

function mapProfileUpdate(row: ProfileRealtimeRow): PartnerProfileUpdate {
  const update: PartnerProfileUpdate = {}
  if ('status_message' in row) update.statusMessage = row.status_message
  if ('status_updated_at' in row) update.statusUpdatedAt = row.status_updated_at
  if ('nickname' in row) update.nickname = row.nickname
  if ('avatar_url' in row) update.avatarUrl = row.avatar_url
  return update
}

export class SupabaseRealtimeClient implements IRealtimeClient {
  subscribeToPartnerProfile(
    coupleId: UUID,
    partnerId: UUID,
    onUpdate: (update: PartnerProfileUpdate) => void
  ): () => void {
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
        if (payload.new) {
          onUpdate(mapProfileUpdate(payload.new))
        }
      }
    )

    channel.subscribe()

    return () => {
      void supabaseBrowser.removeChannel(channel)
    }
  }

  subscribeToCoupleTable({
    table,
    coupleId,
    channelKey,
    onUpsert,
    onDelete,
    onSubscribed,
  }: CoupleTableSubscription): () => void {
    const channel = supabaseBrowser
      .channel(`${table}-sync-${coupleId}-${channelKey}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table, filter: `couple_id=eq.${coupleId}` },
        () => onUpsert()
      )
      // A deletion only carries the row id, so the couple filter above never matches one.
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table }, ({ old }) => {
        if (typeof old.id === 'string') onDelete(old.id)
      })
      // Also runs after a reconnect: whatever changed while offline was not delivered.
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') onSubscribed()
      })

    return () => {
      void supabaseBrowser.removeChannel(channel)
    }
  }
}
