// ============================================================
// Wishlist domain entity
// ============================================================
import { BaseEntity, UUID } from '@/domain/shared/types'

export type WishCategory = 'CAFE' | 'RESTAURANT' | 'EXHIBITION' | 'TRIP' | 'ETC'

export interface WishItem extends BaseEntity {
  readonly coupleId: UUID
  readonly creatorId: UUID
  readonly title: string
  /** An Instagram or blog post about the place. */
  readonly linkUrl?: string
  readonly category: WishCategory
  /** Everyone who liked it. */
  readonly agreedBy: readonly UUID[]
}

export type NewWish = Omit<WishItem, 'id' | 'createdAt' | 'updatedAt' | 'agreedBy'>
