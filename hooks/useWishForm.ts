import { useRef, useState } from 'react'
import { sanitizeExternalUrl } from '@/domain/shared/url'
import { WishCategory, WishItem } from '@/domain/wishlist/entities/WishItem'
import { wishlistUseCase } from '@/infrastructure/di/usecases'
import { attempt } from './attempt'
import { useAuthStore } from './useAuthStore'
import { useCoupleStore } from './useCoupleStore'
import { showToast } from './useToast'

const FAILED = '장소를 저장하지 못했습니다'

/**
 * State of the form that saves a place. Lives in the sheet, so typing does not redraw the list.
 * `onSaved` always runs, `onDone` only when the sheet has not been closed since.
 */
export function useWishForm({
  onSaved,
  onDone,
}: {
  onSaved: (wish: WishItem) => void
  onDone: () => void
}) {
  const userId = useAuthStore((s) => s.user?.id)
  const coupleId = useCoupleStore((s) => s.couple?.id)
  const [title, setTitle] = useState('')
  const [url, setUrl] = useState('')
  const [category, setCategory] = useState<WishCategory>('RESTAURANT')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  /** Changes when the sheet closes, so a late answer leaves the next entry alone. */
  const visit = useRef(0)
  const canSave = title.trim().length > 0 && !saving

  const clearText = () => {
    setTitle('')
    setUrl('')
  }

  /** Keeps what was typed for the next time, unless it is being saved right now. */
  const leave = () => {
    visit.current += 1
    setError(null)
    if (saving) clearText()
  }

  const save = async () => {
    if (!canSave || !userId || !coupleId) return
    setError(null)

    const linkUrl = sanitizeExternalUrl(url) ?? undefined
    if (url.trim() && !linkUrl) {
      setError('링크는 http:// 또는 https://로 시작하는 올바른 주소여야 합니다.')
      return
    }

    const current = visit.current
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
      if (current === visit.current) setError(`${FAILED}: ${saveError}`)
      else showToast(FAILED)
      return
    }
    onSaved(data)
    showToast('장소를 저장했어요')
    if (current !== visit.current) return
    clearText()
    onDone()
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
    leave,
    save,
  }
}
