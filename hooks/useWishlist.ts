import { useCallback, useEffect, useState } from 'react'
import { WishCategory, WishItem } from '@/domain/wishlist/entities/WishItem'
import { sanitizeExternalUrl } from '@/domain/shared/url'
import { wishlistUseCase } from '@/infrastructure/di/usecases'
import { useAuthStore } from './useAuthStore'
import { useCoupleStore } from './useCoupleStore'
import { useCoupleTableSync } from './useCoupleTableSync'
import { showToast } from './useToast'

/** Shared wishlist data plus the state of the add-wish form. */
export function useWishlist() {
  const user = useAuthStore((s) => s.user)
  const coupleId = useCoupleStore((s) => s.couple?.id)
  const [wishlist, setWishlist] = useState<WishItem[]>([])
  const [isLoaded, setIsLoaded] = useState(false)
  const [loadCount, setLoadCount] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [agreeingId, setAgreeingId] = useState<string | null>(null)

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
      if (loadError) {
        setError(`저장한 장소를 불러오지 못했습니다: ${loadError}`)
        return
      }
      setIsLoaded(true)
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
        setFormError(`장소를 저장하지 못했습니다: ${saveError ?? '알 수 없는 오류'}`)
        return
      }
      // The live update may have added it already.
      setWishlist((prev) => [data, ...prev.filter((wish) => wish.id !== data.id)])
      setTitle('')
      setUrl('')
      setIsFormOpen(false)
      showToast('장소를 저장했어요')
    } catch (err) {
      setFormError(err instanceof Error ? err.message : '장소를 저장하는 중 오류가 발생했습니다.')
    } finally {
      setSaving(false)
    }
  }

  const toggleAgree = async (wish: WishItem) => {
    if (!user || agreeingId) return
    setAgreeingId(wish.id)
    setError(null)
    try {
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
    } catch (err) {
      setError(err instanceof Error ? err.message : '좋아요 반영 중 오류가 발생했습니다.')
    } finally {
      setAgreeingId(null)
    }
  }

  return {
    wishlist,
    isLoaded,
    reload,
    retry: () => {
      setError(null)
      reload()
    },
    error,
    clearError: () => setError(null),
    agreeingId,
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
