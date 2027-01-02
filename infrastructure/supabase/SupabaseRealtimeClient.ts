// ============================================================
// SupabaseRealtimeClient - Supabase Realtime implementation of IRealtimeClient
// ============================================================
import {
  CoupleTableSubscription,
  IRealtimeClient,
  PartnerProfileSubscription,
  PartnerProfileUpdate,
} from '@/domain/shared/ports/IRealtimeClient'
import type { SupabaseClient } from '@supabase/supabase-js'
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
  constructor(private readonly client: SupabaseClient = supabaseBrowser) {}

  subscribeToPartnerProfile({
    coupleId,
    partnerId,
    channelKey,
    onUpdate,
  }: PartnerProfileSubscription): () => void {
    const channel = this.client.channel(`couple-realtime-${coupleId}-${channelKey}`)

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
      void this.client.removeChannel(channel)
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
    const channel = this.client
      .channel(`${table}-sync-${coupleId}-${channelKey}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table, filter: `couple_id=eq.${coupleId}` },
        () => onUpsert()
      )
      // A deletion only carries the row id, so the couple filter above never matches one.
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table }, ({ old }) => {
        if (typeof old?.id === 'string') onDelete(old.id)
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') onSubscribed()
      })

    return () => {
      void this.client.removeChannel(channel)
    }
  }
}
