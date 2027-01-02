import { useCallback, useState } from 'react'
import { create } from 'zustand'
import {
  CALENDAR_ACCESS_DENIED,
  DeviceCalendarOptions,
} from '@/application/schedule/usecases/DeviceCalendarUseCase'
import type { HexColor } from '@/domain/schedule/utils/scheduleColor'
import { deviceCalendarUseCase } from '@/infrastructure/di/usecases'
import { attempt } from './attempt'
import { useAuthStore } from './useAuthStore'
import { useCoupleStore } from './useCoupleStore'
import { useScheduleRevision } from './useScheduleRevision'
import { showToast } from './useToast'

/** Why the last copy in the background failed. */
export const useDeviceCalendarStore = create<{ syncError: string | null }>(() => ({
  syncError: null,
}))

const TRY_LATER = '잠시 후 다시 시도해 주세요.'

export const canConnectCalendar = () => deviceCalendarUseCase.isAvailable()

/** State and save logic of the phone calendar settings. */
export function useDeviceCalendar(onSaved: () => void) {
  const userId = useAuthStore((s) => s.user?.id)
  const coupleId = useCoupleStore((s) => s.couple?.id)
  const syncError = useDeviceCalendarStore((s) => s.syncError)
  const [options, setOptions] = useState<DeviceCalendarOptions | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)

  const load = useCallback(async () => {
    if (!userId) return
    const loaded = await attempt(() => deviceCalendarUseCase.getOptions(userId), TRY_LATER)
    setOptions(loaded.data)
    setError(loaded.error)
  }, [userId])

  const toggleImport = (id: string) =>
    setOptions(
      (now) =>
        now && {
          ...now,
          importedIds: now.importedIds.includes(id)
            ? now.importedIds.filter((one) => one !== id)
            : [...now.importedIds, id],
        }
    )

  const setCalendarColor = (id: string, color: HexColor | null) =>
    setOptions((now) => {
      if (!now) return now
      const next = { ...(now.calendarColors ?? {}) }
      if (color === null) delete next[id]
      else next[id] = color
      return { ...now, calendarColors: next }
    })

  const save = async () => {
    if (!options || !userId || !coupleId || isSaving) return
    setIsSaving(true)
    setError(null)
    const { error: saveError } = await attempt(
      () => deviceCalendarUseCase.choose(userId, coupleId, options),
      TRY_LATER
    )
    setIsSaving(false)
    if (saveError !== null) {
      setError(`달력을 연결하지 못했습니다: ${saveError}`)
      return
    }
    useDeviceCalendarStore.setState({ syncError: null })
    useScheduleRevision.getState().bump()
    showToast('달력 연결을 저장했어요')
    onSaved()
  }

  return {
    options,
    /** Loading explains itself; otherwise say what went wrong since the last visit. */
    error: error ?? (options && syncError),
    /** Only the system settings can help. */
    isDenied: error === CALENDAR_ACCESS_DENIED,
    isSaving,
    load,
    toggleImport,
    setCalendarColor,
    toggleExport: () => setOptions((now) => now && { ...now, isExporting: !now.isExporting }),
    save,
  }
}
