// ============================================================
// IRealtimeClient - Port for realtime partner and table sync
// ============================================================
import { UUID } from '@/domain/shared/types'

export interface PartnerProfileUpdate {
  readonly statusMessage?: string | null
  readonly statusUpdatedAt?: string | null
  readonly nickname?: string | null
  readonly avatarUrl?: string | null
}

export type CoupleSyncTable = 'schedules' | 'wishlists' | 'anniversaries' | 'external_events'

export interface CoupleTableSubscription {
  readonly table: CoupleSyncTable
  readonly coupleId: UUID
  /** Unique per subscriber: a second subscription on the same channel is rejected. */
  readonly channelKey: string
  readonly onUpsert: () => void
  readonly onDelete: (deletedId: string) => void
  /**
   * Runs on the first connection as well as after a reconnect. Changes between the first read and
   * the connection are not delivered either, so the list has to be read again both times.
   */
  readonly onSubscribed: () => void
}

export interface PartnerProfileSubscription {
  readonly coupleId: UUID
  readonly partnerId: UUID
  readonly channelKey: string
  readonly onUpdate: (update: PartnerProfileUpdate) => void
}

export interface IRealtimeClient {
  subscribeToPartnerProfile(options: PartnerProfileSubscription): () => void
  subscribeToCoupleTable(options: CoupleTableSubscription): () => void
}
