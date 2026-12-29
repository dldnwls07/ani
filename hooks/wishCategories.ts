import type { WishCategory } from '@/domain/wishlist/entities/WishItem'

export const WISH_CATEGORY_LABELS: Record<WishCategory, string> = {
  RESTAURANT: '맛집',
  CAFE: '카페',
  EXHIBITION: '전시',
  TRIP: '여행',
  ETC: '기타',
}

export const WISH_CATEGORIES = Object.keys(WISH_CATEGORY_LABELS) as WishCategory[]
