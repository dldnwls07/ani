import { useEffect, useState } from 'react'
import { reminderUseCase } from '@/infrastructure/di/usecases'
import { attempt } from './attempt'
import { useCoupleStore } from './useCoupleStore'
import { useCoupleTableSync } from './useCoupleTableSync'
import { useReminderStore } from './useReminderStore'
import { useScheduleRevision } from './useScheduleRevision'

/** Keeps the alerts of this device up to date while the app is open. */
export function useReminderSync() {
  const coupleId = useCoupleStore((s) => s.couple?.id)
  const revision = useScheduleRevision((s) => s.revision)
  const [changeCount, setChangeCount] = useState(0)

  useEffect(() => {
    if (!coupleId) return
    let active = true
    const sync = async () => {
      // A failure leaves the alerts from before. The next change or start tries again.
      const { data, error } = await attempt(
        () => reminderUseCase.sync(coupleId),
        '잠시 후 다시 시도해 주세요.'
      )
      if (!active) return
      if (error !== null) useReminderStore.getState().setError(`알림을 맞추지 못했습니다: ${error}`)
      else useReminderStore.getState().setReminders(data)
    }
    void sync()
    return () => {
      active = false
    }
  }, [coupleId, revision, changeCount])

  useCoupleTableSync({
    table: 'schedules',
    coupleId,
    hasRow: () => true,
    onChange: () => setChangeCount((count) => count + 1),
  })
}
