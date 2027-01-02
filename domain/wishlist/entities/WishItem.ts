// ============================================================
// Wishlist domain entity
// ============================================================
import { BaseEntity, UUID } from '@/domain/shared/types'

export type WishCategory = 'CAFE' | 'RESTAURANT' | 'EXHIBITION' | 'TRIP' | 'ETC'

export interface WishItem extends BaseEntity {
  coupleId: UUID
  creatorId: UUID
  title: string
  /** An Instagram or blog post about the place. */
  linkUrl?: string
  category: WishCategory
  /** Everyone who liked it. */
  agreedBy: readonly UUID[]
}

export type NewWish = Omit<WishItem, 'id' | 'createdAt' | 'updatedAt' | 'agreedBy'>
