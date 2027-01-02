// ============================================================
// IRealtimeClient - Port for realtime partner and table sync
// ============================================================
import { UUID } from '@/domain/shared/types'

export interface PartnerProfileUpdate {
  statusMessage?: string | null
  statusUpdatedAt?: string | null
  nickname?: string | null
  avatarUrl?: string | null
}

export type CoupleSyncTable = 'schedules' | 'wishlists'

export interface CoupleTableSubscription {
  table: CoupleSyncTable
  coupleId: UUID
  /** Unique per subscriber: a second subscription on the same channel is rejected. */
  channelKey: string
  onUpsert: () => void
  onDelete: (deletedId: string) => void
  /**
   * Runs on the first connection as well as after a reconnect. Changes between the first read and
   * the connection are not delivered either, so the list has to be read again both times.
   */
  onSubscribed: () => void
}

export interface PartnerProfileSubscription {
  coupleId: UUID
  partnerId: UUID
  channelKey: string
  onUpdate: (update: PartnerProfileUpdate) => void
}

export interface IRealtimeClient {
  subscribeToPartnerProfile(options: PartnerProfileSubscription): () => void
  subscribeToCoupleTable(options: CoupleTableSubscription): () => void
}
