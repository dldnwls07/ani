import { create } from 'zustand'
import { Reminder } from '@/domain/schedule/entities/Reminder'
import { UUID } from '@/domain/shared/types'

interface ReminderState {
  /** Minutes before, by schedule. Null until they have loaded. */
  minutesById: ReadonlyMap<UUID, number> | null
  setReminders: (reminders: readonly Reminder[]) => void
  setReminder: (scheduleId: UUID, minutesBefore: number | null) => void
  reset: () => void
}

export const useReminderStore = create<ReminderState>((set) => ({
  minutesById: null,
  setReminders: (reminders) =>
    set({
      minutesById: new Map(
        reminders.map(({ scheduleId, minutesBefore }) => [scheduleId, minutesBefore])
      ),
    }),
  setReminder: (scheduleId, minutesBefore) =>
    set(({ minutesById }) => {
      if (minutesById === null) return {}
      const next = new Map(minutesById)
      if (minutesBefore === null) next.delete(scheduleId)
      else next.set(scheduleId, minutesBefore)
      return { minutesById: next }
    }),
  reset: () => set({ minutesById: null }),
}))
