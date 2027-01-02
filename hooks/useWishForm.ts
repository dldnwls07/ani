import { useState } from 'react'
import { sanitizeExternalUrl } from '@/domain/shared/url'
import { WishCategory, WishItem } from '@/domain/wishlist/entities/WishItem'
import { wishlistUseCase } from '@/infrastructure/di/usecases'
import { attempt } from './attempt'
import { useAuthStore } from './useAuthStore'
import { useCoupleStore } from './useCoupleStore'
import { showToast } from './useToast'

/** State of the form that saves a place. Lives in the sheet, so typing does not redraw the list. */
export function useWishForm({ onSaved }: { onSaved: (wish: WishItem) => void }) {
  const userId = useAuthStore((s) => s.user?.id)
  const coupleId = useCoupleStore((s) => s.couple?.id)
  const [title, setTitle] = useState('')
  const [url, setUrl] = useState('')
  const [category, setCategory] = useState<WishCategory>('RESTAURANT')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const canSave = title.trim().length > 0 && !saving

  const save = async () => {
    if (!canSave || !userId || !coupleId) return
    setError(null)

    const linkUrl = sanitizeExternalUrl(url) ?? undefined
    if (url.trim() && !linkUrl) {
      setError('링크는 http:// 또는 https://로 시작하는 올바른 주소여야 합니다.')
      return
    }

    setSaving(true)
    const { data, error: saveError } = await attempt(
      () =>
        wishlistUseCase.createWish({
          coupleId,
          creatorId: userId,
          title: title.trim(),
          linkUrl,
          category,
        }),
      '잠시 후 다시 시도해 주세요.'
    )
    setSaving(false)
    if (saveError !== null) {
      setError(`장소를 저장하지 못했습니다: ${saveError}`)
      return
    }
    setTitle('')
    setUrl('')
    onSaved(data)
    showToast('장소를 저장했어요')
  }

  return {
    title,
    setTitle,
    url,
    setUrl,
    category,
    setCategory,
    saving,
    canSave,
    error,
    clearError: () => setError(null),
    save,
  }
}
