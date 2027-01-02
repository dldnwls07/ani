import { useCallback, useEffect, useRef, useState } from 'react'
import { Anniversary } from '@/domain/couple/entities/Anniversary'
import { doesAnniversaryOccurOn, getMilestones } from '@/domain/couple/utils/anniversary'
import { anniversaryUseCase } from '@/infrastructure/di/usecases'
import { attempt } from './attempt'
import { useCoupleStore } from './useCoupleStore'
import { useCoupleTableSync } from './useCoupleTableSync'
import { showToast } from './useToast'

const TRY_LATER = '잠시 후 다시 시도해 주세요.'

/** The couple's milestones and the dates they saved. */
export function useAnniversaries() {
  const coupleId = useCoupleStore((s) => s.couple?.id)
  const connectionDate = useCoupleStore((s) => s.couple?.connectionDate)
  const [anniversaries, setAnniversaries] = useState<readonly Anniversary[]>([])
  const [loadError, setLoadError] = useState<string | null>(null)
  const [removeError, setRemoveError] = useState<string | null>(null)
  const [loadCount, setLoadCount] = useState(0)
  const removing = useRef(new Set<string>())

  useEffect(() => {
    if (!coupleId) return
    let active = true
    void attempt(() => anniversaryUseCase.getAnniversaries(coupleId), TRY_LATER).then(
      ({ data, error }) => {
        if (!active) return
        setLoadError(error !== null ? `기념일을 불러오지 못했습니다: ${error}` : null)
        if (data) setAnniversaries(data)
      }
    )
    return () => {
      active = false
    }
  }, [coupleId, loadCount])

  const reload = useCallback(() => setLoadCount((count) => count + 1), [])

  useCoupleTableSync({
    table: 'anniversaries',
    coupleId,
    hasRow: (id) => anniversaries.some((item) => item.id === id),
    onChange: reload,
  })

  const savedOn = (day: Date) => anniversaries.filter((item) => doesAnniversaryOccurOn(item, day))
  const milestonesOn = (day: Date) => (connectionDate ? getMilestones(connectionDate, day) : [])

  const remove = async (id: string) => {
    if (removing.current.has(id)) return
    removing.current.add(id)
    setRemoveError(null)
    const { error } = await attempt(
      () => anniversaryUseCase.deleteAnniversary(id),
      TRY_LATER
    )
    removing.current.delete(id)
    if (error !== null) {
      setRemoveError(`기념일을 삭제하지 못했습니다: ${error}`)
      return
    }
    reload()
    showToast('기념일을 삭제했어요')
  }

  return {
    loadError,
    removeError,
    clearRemoveError: () => setRemoveError(null),
    reload,
    savedOn,
    milestonesOn,
    /** Every anniversary title of the day. */
    titlesOn: (day: Date) => [...milestonesOn(day), ...savedOn(day).map((item) => item.title)],
    remove,
  }
}
