import { useState } from 'react'
import { formatLocalDate } from '@/domain/shared/localDate'
import { anniversaryUseCase } from '@/infrastructure/di/usecases'
import { attempt } from './attempt'
import { useCoupleStore } from './useCoupleStore'
import { showToast } from './useToast'

/** State of the form that saves a date. Lives in the sheet, so typing does not redraw the month. */
export function useAnniversaryForm({
  initialDay,
  onSaved,
}: {
  initialDay: Date
  onSaved: () => void
}) {
  const coupleId = useCoupleStore((s) => s.couple?.id)
  const [title, setTitle] = useState('')
  const [day, setDay] = useState(initialDay)
  const [isRecurring, setIsRecurring] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const canSave = title.trim().length > 0 && !saving

  const save = async () => {
    if (!canSave || !coupleId) return
    setSaving(true)
    setError(null)
    const { error: saveError } = await attempt(
      () =>
        anniversaryUseCase.addAnniversary({
          coupleId,
          title,
          date: formatLocalDate(day),
          isRecurring,
        }),
      '잠시 후 다시 시도해 주세요.'
    )
    setSaving(false)
    if (saveError !== null) {
      setError(`기념일을 저장하지 못했습니다: ${saveError}`)
      return
    }
    showToast('기념일을 저장했어요')
    onSaved()
  }

  return {
    title,
    setTitle,
    day,
    setDay,
    isRecurring,
    toggleRecurring: () => setIsRecurring((prev) => !prev),
    saving,
    canSave,
    error,
    save,
  }
}
