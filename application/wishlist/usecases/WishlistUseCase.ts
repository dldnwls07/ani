// ============================================================
// WishlistUseCase - Wishlist CRUD and agreement logic (Pure Application layer)
// ============================================================
import { WishItem } from '@/domain/wishlist/entities/WishItem'
import { IWishlistRepository } from '@/domain/wishlist/repositories/IWishlistRepository'
import { Result, UUID } from '@/domain/shared/types'

export class WishlistUseCase {
  constructor(private readonly wishlistRepository: IWishlistRepository) {}

  async getWishlist(coupleId: UUID): Promise<Result<WishItem[]>> {
    return this.wishlistRepository.findByCoupleId(coupleId)
  }

  async createWish(
    wish: Omit<WishItem, 'id' | 'createdAt' | 'agreedBy'>
  ): Promise<Result<WishItem>> {
    return this.wishlistRepository.create(wish)
  }

  async toggleAgree(
    wishId: UUID,
    userId: UUID,
    currentAgreed: UUID[]
  ): Promise<Result<UUID[]>> {
    const newAgreed = currentAgreed.includes(userId)
      ? currentAgreed.filter((id) => id !== userId)
      : [...currentAgreed, userId]

    const { error } = await this.wishlistRepository.updateAgreedBy(wishId, newAgreed)
    if (error) return { data: null, error }
    return { data: newAgreed, error: null }
  }

  async deleteWish(id: UUID): Promise<Result<void>> {
    return this.wishlistRepository.delete(id)
  }
}
