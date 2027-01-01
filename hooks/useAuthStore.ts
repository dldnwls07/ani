import { create } from 'zustand'
import { User } from '@/domain/user/entities/User'

interface AuthState {
  user: User | null
  isAuthenticated: boolean
  isInitialized: boolean
  needsNickname: boolean
  setUser: (user: User | null) => void
  setInitialized: (initialized: boolean) => void
  setNeedsNickname: (needsNickname: boolean) => void
  reset: () => void
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  isAuthenticated: false,
  isInitialized: false,
  needsNickname: false,
  setUser: (user) => set({ user, isAuthenticated: Boolean(user) }),
  setInitialized: (isInitialized) => set({ isInitialized }),
  setNeedsNickname: (needsNickname) => set({ needsNickname }),
  reset: () => set({ user: null, isAuthenticated: false, needsNickname: false }),
}))
