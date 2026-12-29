import { create } from 'zustand'

/** Bumped when schedules change outside a mounted schedule list, so every list refetches. */
export const useScheduleRevision = create<{ revision: number; bump: () => void }>((set) => ({
  revision: 0,
  bump: () => set((state) => ({ revision: state.revision + 1 })),
}))
