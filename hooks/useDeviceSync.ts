import { useEffect, useState } from 'react'
import { deviceCalendarUseCase, reminderUseCase } from '@/infrastructure/di/usecases'
import { attempt } from './attempt'
import { useAuthStore } from './useAuthStore'
import { useCoupleStore } from './useCoupleStore'
import { useCoupleTableSync } from './useCoupleTableSync'
import { useDeviceCalendarStore } from './useDeviceCalendar'
import { useReminderStore } from './useReminderStore'
import { useScheduleRevision } from './useScheduleRevision'

const TRY_LATER = '잠시 후 다시 시도해 주세요.'

/** Keeps the alerts and the calendar of this phone up to date while the app is open. */
export function useDeviceSync() {
  const userId = useAuthStore((s) => s.user?.id)
  const coupleId = useCoupleStore((s) => s.couple?.id)
  const revision = useScheduleRevision((s) => s.revision)
  const [changeCount, setChangeCount] = useState(0)

  useEffect(() => {
    if (!userId || !coupleId) return
    let active = true
    // A failure leaves what the phone has from before. The next change or start tries again.
    const syncReminders = async () => {
      const { data, error } = await attempt(() => reminderUseCase.sync(coupleId), TRY_LATER)
      if (!active) return
      if (error !== null) useReminderStore.getState().setError(`알림을 맞추지 못했습니다: ${error}`)
      else useReminderStore.getState().setReminders(data)
    }
    const syncCalendar = async () => {
      const { error } = await attempt(
        () => deviceCalendarUseCase.sync(userId, coupleId),
        TRY_LATER
      )
      if (active) useDeviceCalendarStore.setState({ syncError: error })
    }
    void syncReminders()
    void syncCalendar()
    return () => {
      active = false
    }
  }, [userId, coupleId, revision, changeCount])

  useCoupleTableSync({
    table: 'schedules',
    coupleId,
    hasRow: () => true,
    onChange: () => setChangeCount((count) => count + 1),
  })
}
