import type { WishCategory } from '@/domain/wishlist/entities/WishItem'

export const WISH_CATEGORY_LABELS: Record<WishCategory, string> = {
  RESTAURANT: '맛집',
  CAFE: '카페',
  EXHIBITION: '전시',
  TRIP: '여행',
  ETC: '기타',
}

/** Recommended places use the same codes plus WALK and SIGHT. Anything else is shown as it came. */
export const getPlaceCategoryLabel = (category: string): string =>
  ({ ...WISH_CATEGORY_LABELS, WALK: '산책', SIGHT: '볼거리' })[category] ?? category

export const WISH_CATEGORIES = Object.keys(WISH_CATEGORY_LABELS) as WishCategory[]
