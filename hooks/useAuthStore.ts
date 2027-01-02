import { create } from 'zustand'
import { User } from '@/domain/user/entities/User'

interface AuthState {
  user: User | null
  isAuthenticated: boolean
  isInitialized: boolean
  needsNickname: boolean
  /** Why the session could not be read. Whoever is signed in stays signed in. */
  sessionError: string | null
  setUser: (user: User | null) => void
  setInitialized: (initialized: boolean) => void
  setNeedsNickname: (needsNickname: boolean) => void
  setSessionError: (sessionError: string | null) => void
  reset: () => void
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  isAuthenticated: false,
  isInitialized: false,
  needsNickname: false,
  sessionError: null,
  setUser: (user) => set({ user, isAuthenticated: Boolean(user) }),
  setInitialized: (isInitialized) => set({ isInitialized }),
  setNeedsNickname: (needsNickname) => set({ needsNickname }),
  setSessionError: (sessionError) => set({ sessionError }),
  reset: () =>
    set({ user: null, isAuthenticated: false, needsNickname: false, sessionError: null }),
}))
