import { create } from 'zustand'

interface ToastState {
  /** A new object for every message, so the same text shown twice restarts the timer. */
  toast: { message: string } | null
  hide: () => void
}

export const useToast = create<ToastState>((set) => ({
  toast: null,
  hide: () => set({ toast: null }),
}))

/** How long a message stays on screen. */
export const TOAST_DURATION_MS = 2500

/** Confirms something that finished. Failures stay next to the control that failed. */
export const showToast = (message: string) => useToast.setState({ toast: { message } })
