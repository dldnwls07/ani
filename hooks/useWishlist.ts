import { useCallback, useEffect, useState } from 'react'
import { WishItem } from '@/domain/wishlist/entities/WishItem'
import { wishlistUseCase } from '@/infrastructure/di/usecases'
import { attempt } from './attempt'
import { useAuthStore } from './useAuthStore'
import { useCoupleStore } from './useCoupleStore'
import { useCoupleTableSync } from './useCoupleTableSync'

const TRY_LATER = '잠시 후 다시 시도해 주세요.'

/** The couple's saved places. */
export function useWishlist() {
  const userId = useAuthStore((s) => s.user?.id)
  const coupleId = useCoupleStore((s) => s.couple?.id)
  const [wishlist, setWishlist] = useState<readonly WishItem[]>([])
  const [isLoaded, setIsLoaded] = useState(false)
  const [loadCount, setLoadCount] = useState(0)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [agreeError, setAgreeError] = useState<string | null>(null)
  const [agreeingId, setAgreeingId] = useState<string | null>(null)

  useEffect(() => {
    if (!coupleId) return
    let active = true
    void attempt(() => wishlistUseCase.getWishlist(coupleId), TRY_LATER).then(({ data, error }) => {
      if (!active) return
      // The newest answer is the one that is shown.
      setAgreeError(null)
      if (error !== null) {
        setLoadError(`저장한 장소를 불러오지 못했습니다: ${error}`)
        return
      }
      setIsLoaded(true)
      setLoadError(null)
      setWishlist(data)
    })
    return () => {
      active = false
    }
  }, [coupleId, loadCount])

  const reload = useCallback(() => setLoadCount((count) => count + 1), [])

  useCoupleTableSync({
    table: 'wishlists',
    coupleId,
    hasRow: (id) => wishlist.some((wish) => wish.id === id),
    onChange: reload,
  })

  const toggleAgree = async (wish: WishItem) => {
    if (!userId || agreeingId) return
    setAgreeingId(wish.id)
    setAgreeError(null)
    const { data, error } = await attempt(() => wishlistUseCase.toggleAgree(wish, userId), TRY_LATER)
    setAgreeingId(null)
    if (error !== null) {
      setAgreeError(`좋아요 반영에 실패했습니다: ${error}`)
      return
    }
    setWishlist((prev) => prev.map((w) => (w.id === wish.id ? { ...w, agreedBy: data } : w)))
  }

  return {
    wishlist,
    isLoaded,
    reload,
    /** Only a failed load can be asked for again. */
    retry:
      loadError === null
        ? undefined
        : () => {
            setLoadError(null)
            reload()
          },
    error: agreeError ?? loadError,
    clearError: () => {
      setLoadError(null)
      setAgreeError(null)
    },
    agreeingId,
    toggleAgree,
    /** Shows a saved place at once. The live update may have added it already. */
    showSaved: (wish: WishItem) =>
      setWishlist((prev) => [wish, ...prev.filter(({ id }) => id !== wish.id)]),
  }
}
