import { useCallback, useEffect, useState } from 'react'
import { format } from 'date-fns'
import { Anniversary } from '@/domain/couple/entities/Anniversary'
import { doesAnniversaryOccurOn, getMilestones } from '@/domain/couple/utils/anniversary'
import { anniversaryUseCase } from '@/infrastructure/di/usecases'
import { useCoupleStore } from './useCoupleStore'
import { showToast } from './useToast'

/** The couple's milestones and the dates they saved, plus the state of the add form. */
export function useAnniversaries() {
  const coupleId = useCoupleStore((s) => s.couple?.id)
  const connectionDate = useCoupleStore((s) => s.couple?.connectionDate)
  const [anniversaries, setAnniversaries] = useState<Anniversary[]>([])
  const [error, setError] = useState<string | null>(null)
  const [loadCount, setLoadCount] = useState(0)

  const [title, setTitle] = useState('')
  const [isRecurring, setIsRecurring] = useState(true)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  useEffect(() => {
    if (!coupleId) return
    let active = true
    void anniversaryUseCase.getAnniversaries(coupleId).then(({ data, error: loadError }) => {
      if (!active) return
      setError(loadError && `기념일을 불러오지 못했습니다: ${loadError}`)
      if (data) setAnniversaries(data)
    })
    return () => {
      active = false
    }
  }, [coupleId, loadCount])

  const reload = useCallback(() => setLoadCount((count) => count + 1), [])

  const savedOn = (day: Date) => anniversaries.filter((item) => doesAnniversaryOccurOn(item, day))
  const milestonesOn = (day: Date) => (connectionDate ? getMilestones(connectionDate, day) : [])

  const resetForm = () => {
    setTitle('')
    setIsRecurring(true)
    setFormError(null)
  }

  const add = async (day: Date): Promise<boolean> => {
    if (!coupleId || saving) return false
    setSaving(true)
    setFormError(null)
    const { error: saveError } = await anniversaryUseCase.addAnniversary({
      coupleId,
      title,
      date: format(day, 'yyyy-MM-dd'),
      isRecurring,
    })
    setSaving(false)
    if (saveError) {
      setFormError(`기념일을 저장하지 못했습니다: ${saveError}`)
      return false
    }
    resetForm()
    reload()
    showToast('기념일을 저장했어요')
    return true
  }

  const remove = async (id: string) => {
    const { error: deleteError } = await anniversaryUseCase.deleteAnniversary(id)
    if (deleteError) {
      setError(`기념일을 삭제하지 못했습니다: ${deleteError}`)
      return
    }
    reload()
    showToast('기념일을 삭제했어요')
  }

  return {
    error,
    clearError: () => setError(null),
    reload,
    savedOn,
    milestonesOn,
    /** Every anniversary title of the day. */
    titlesOn: (day: Date) => [...milestonesOn(day), ...savedOn(day).map((item) => item.title)],
    remove,
    form: {
      title,
      isRecurring,
      saving,
      error: formError,
      setTitle,
      toggleRecurring: () => setIsRecurring((prev) => !prev),
      reset: resetForm,
      add,
    },
  }
}
