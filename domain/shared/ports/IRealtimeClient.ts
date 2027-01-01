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
  channelKey: string
  onUpsert: () => void
  onDelete: (deletedId: string) => void
  onSubscribed: () => void
}

export interface IRealtimeClient {
  subscribeToPartnerProfile(
    coupleId: UUID,
    partnerId: UUID,
    onUpdate: (update: PartnerProfileUpdate) => void
  ): () => void
  subscribeToCoupleTable(options: CoupleTableSubscription): () => void
}
