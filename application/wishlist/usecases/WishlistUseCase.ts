// ============================================================
// WishlistUseCase - Wishlist CRUD and agreement logic (Pure Application layer)
// ============================================================
import { NewWish, WishItem } from '@/domain/wishlist/entities/WishItem'
import { IWishlistRepository } from '@/domain/wishlist/repositories/IWishlistRepository'
import { Result, UUID } from '@/domain/shared/types'

export class WishlistUseCase {
  constructor(private readonly wishlistRepository: IWishlistRepository) {}

  async getWishlist(coupleId: UUID): Promise<Result<readonly WishItem[]>> {
    return this.wishlistRepository.findByCoupleId(coupleId)
  }

  async createWish(wish: NewWish): Promise<Result<WishItem>> {
    return this.wishlistRepository.create(wish)
  }

  /** Flips what the person saw on `wish`. Returns everyone who agrees now. */
  async toggleAgree(wish: WishItem, userId: UUID): Promise<Result<readonly UUID[]>> {
    return this.wishlistRepository.setAgreement(wish.id, userId, !wish.agreedBy.includes(userId))
  }
}
