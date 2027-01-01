// ============================================================
// IWishlistRepository - Wishlist domain repository interface
// ============================================================
import { WishItem } from '@/domain/wishlist/entities/WishItem'
import { UUID, Result } from '@/domain/shared/types'

export interface IWishlistRepository {
  findByCoupleId(coupleId: UUID): Promise<Result<WishItem[]>>
  create(wish: Omit<WishItem, 'id' | 'createdAt' | 'agreedBy'>): Promise<Result<WishItem>>
  /** Adds or removes one person without touching the partner's choice. Returns the new list. */
  setAgreement(id: UUID, userId: UUID, agrees: boolean): Promise<Result<UUID[]>>
  delete(id: UUID): Promise<Result<void>>
}
