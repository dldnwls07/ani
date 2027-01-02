import { useRef, useState } from 'react'
import { formatLocalDate } from '@/domain/shared/localDate'
import { anniversaryUseCase } from '@/infrastructure/di/usecases'
import { attempt } from './attempt'
import { useCoupleStore } from './useCoupleStore'
import { showToast } from './useToast'

const FAILED = '기념일을 저장하지 못했습니다'

/**
 * State of the form that saves a date. Lives in the sheet, so typing does not redraw the month.
 * `onSaved` always runs, `onDone` only when the sheet has not been closed since.
 */
export function useAnniversaryForm({
  initialDay,
  onSaved,
  onDone,
}: {
  initialDay: Date
  onSaved: () => void
  onDone: () => void
}) {
  const coupleId = useCoupleStore((s) => s.couple?.id)
  const [title, setTitle] = useState('')
  const [pickedDay, setPickedDay] = useState<Date | null>(null)
  const [isRecurring, setIsRecurring] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  /** Changes when the sheet closes, so a late answer leaves the next entry alone. */
  const visit = useRef(0)
  const day = pickedDay ?? initialDay
  const canSave = title.trim().length > 0 && !saving

  const reset = () => {
    visit.current += 1
    setTitle('')
    setPickedDay(null)
    setIsRecurring(true)
    setError(null)
  }

  const save = async () => {
    if (!canSave || !coupleId) return
    const current = visit.current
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
      if (current === visit.current) setError(`${FAILED}: ${saveError}`)
      else showToast(FAILED)
      return
    }
    showToast('기념일을 저장했어요')
    onSaved()
    if (current === visit.current) onDone()
  }

  return {
    title,
    setTitle,
    day,
    setDay: setPickedDay,
    isRecurring,
    toggleRecurring: () => setIsRecurring((prev) => !prev),
    saving,
    canSave,
    error,
    save,
    reset,
  }
}

export type AnniversaryForm = ReturnType<typeof useAnniversaryForm>
