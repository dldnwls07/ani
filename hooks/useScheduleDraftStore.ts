import { create } from 'zustand'
import type { AttendeeForViewer } from '@/domain/schedule/utils/attendee'

/** One-shot prefill handed from another tab (e.g. Wishlist) to the calendar schedule sheet. */
export interface ScheduleDraft {
  readonly title: string
  readonly notes: string
  readonly attendee: AttendeeForViewer
}

interface ScheduleDraftState {
  draft: ScheduleDraft | null
  setDraft: (draft: ScheduleDraft) => void
  consumeDraft: () => ScheduleDraft | null
  clear: () => void
}

export const useScheduleDraftStore = create<ScheduleDraftState>((set, get) => ({
  draft: null,
  setDraft: (draft) => set({ draft }),
  consumeDraft: () => {
    const current = get().draft
    if (current !== null) set({ draft: null })
    return current
  },
  clear: () => set({ draft: null }),
}))
