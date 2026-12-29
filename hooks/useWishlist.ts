import { useCallback, useEffect, useState } from 'react'
import { WishCategory, WishItem } from '@/domain/wishlist/entities/WishItem'
import { sanitizeExternalUrl } from '@/domain/shared/url'
import { wishlistUseCase } from '@/infrastructure/di/usecases'
import { useAuthStore } from './useAuthStore'
import { useCoupleStore } from './useCoupleStore'
import { useCoupleTableSync } from './useCoupleTableSync'

/** Shared wishlist data plus the state of the add-wish form. */
export function useWishlist() {
  const user = useAuthStore((s) => s.user)
  const coupleId = useCoupleStore((s) => s.couple?.id)
  const [wishlist, setWishlist] = useState<WishItem[]>([])
  const [isLoaded, setIsLoaded] = useState(false)
  const [loadCount, setLoadCount] = useState(0)
  const [error, setError] = useState<string | null>(null)

  const [isFormOpen, setIsFormOpen] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [title, setTitle] = useState('')
  const [url, setUrl] = useState('')
  const [category, setCategory] = useState<WishCategory>('RESTAURANT')

  useEffect(() => {
    if (!coupleId) return
    let active = true
    void wishlistUseCase.getWishlist(coupleId).then(({ data, error: loadError }) => {
      if (!active) return
      setIsLoaded(true)
      if (loadError) {
        setError(`위시리스트를 불러오지 못했습니다: ${loadError}`)
        return
      }
      setError(null)
      if (data) setWishlist(data)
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

  const openForm = () => {
    setFormError(null)
    setIsFormOpen(true)
  }

  const addWish = async () => {
    if (!title.trim() || !user || !coupleId || saving) return
    setFormError(null)

    const pioneerUrl = sanitizeExternalUrl(url) ?? undefined
    if (url.trim() && !pioneerUrl) {
      setFormError('링크는 http:// 또는 https://로 시작하는 올바른 주소여야 합니다.')
      return
    }

    setSaving(true)
    try {
      const { data, error: saveError } = await wishlistUseCase.createWish({
        coupleId,
        creatorId: user.id,
        title: title.trim(),
        pioneerUrl,
        category,
      })
      if (saveError || !data) {
        setFormError(`위시 등록에 실패했습니다: ${saveError ?? '알 수 없는 오류'}`)
        return
      }
      // The live update may have added it already.
      setWishlist((prev) => [data, ...prev.filter((wish) => wish.id !== data.id)])
      setTitle('')
      setUrl('')
      setIsFormOpen(false)
    } catch (err) {
      setFormError(err instanceof Error ? err.message : '위시 등록 중 오류가 발생했습니다.')
    } finally {
      setSaving(false)
    }
  }

  const toggleAgree = async (wish: WishItem) => {
    if (!user) return
    setError(null)
    const { data, error: agreeError } = await wishlistUseCase.toggleAgree(
      wish.id,
      user.id,
      wish.agreedBy
    )
    if (agreeError || !data) {
      setError(`좋아요 반영에 실패했습니다: ${agreeError ?? '알 수 없는 오류'}`)
      return
    }
    setWishlist((prev) => prev.map((w) => (w.id === wish.id ? { ...w, agreedBy: data } : w)))
  }

  return {
    wishlist,
    isLoaded,
    reload,
    error,
    clearError: () => setError(null),
    toggleAgree,
    form: {
      isOpen: isFormOpen,
      error: formError,
      saving,
      title,
      url,
      category,
      setTitle,
      setUrl,
      setCategory,
      open: openForm,
      close: () => setIsFormOpen(false),
      save: addWish,
    },
  }
}
