import { withAgreement } from '@/domain/wishlist/utils/agreement'
import { NewWish, WishItem } from '@/domain/wishlist/entities/WishItem'
import { IWishlistRepository } from '@/domain/wishlist/repositories/IWishlistRepository'
import { UUID, Result } from '@/domain/shared/types'

export class MockWishlistRepository implements IWishlistRepository {
  private mockWishlist: WishItem[] = [
    {
      id: '00000000-0000-0000-0000-000000000001' as UUID,
      coupleId: '00000000-0000-0000-0000-000000000000' as UUID,
      creatorId: '00000000-0000-0000-0000-000000000010' as UUID,
      title: 'Mock 데이트 코스 1',
      linkUrl: 'https://example.com/1',
      category: 'CAFE',
      agreedBy: [],
      createdAt: new Date().toISOString()
    }
  ]

  async findByCoupleId(coupleId: UUID): Promise<Result<WishItem[]>> {
    const list = this.mockWishlist.filter(w => w.coupleId === coupleId)
    return { data: list, error: null }
  }

  async create(wish: NewWish): Promise<Result<WishItem>> {
    const newItem: WishItem = {
      id: crypto.randomUUID() as UUID,
      ...wish,
      agreedBy: [],
      createdAt: new Date().toISOString()
    }
    // Newest first, as the database returns them.
    this.mockWishlist.unshift(newItem)
    return { data: newItem, error: null }
  }

  async setAgreement(id: UUID, userId: UUID, agrees: boolean): Promise<Result<readonly UUID[]>> {
    const index = this.mockWishlist.findIndex((w) => w.id === id)
    if (index === -1) return { data: null, error: '삭제된 장소입니다.' }
    const wish = this.mockWishlist[index]
    const agreedBy = withAgreement(wish.agreedBy, userId, agrees)
    this.mockWishlist[index] = { ...wish, agreedBy }
    return { data: agreedBy, error: null }
  }
}
