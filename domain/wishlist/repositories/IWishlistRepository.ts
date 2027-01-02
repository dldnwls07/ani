// ============================================================
// IWishlistRepository - Wishlist domain repository interface
// ============================================================
import { NewWish, WishItem } from '@/domain/wishlist/entities/WishItem'
import { UUID, Result } from '@/domain/shared/types'

export interface IWishlistRepository {
  findByCoupleId(coupleId: UUID): Promise<Result<readonly WishItem[]>>
  create(wish: NewWish): Promise<Result<WishItem>>
  /** Adds or removes one person without touching the partner's choice. Returns the new list. */
  setAgreement(id: UUID, userId: UUID, agrees: boolean): Promise<Result<readonly UUID[]>>
}
