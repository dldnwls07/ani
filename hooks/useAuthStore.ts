import { create } from 'zustand'
import { User } from '@/domain/user/entities/User'

interface AuthState {
  user: User | null
  isAuthenticated: boolean
  isInitialized: boolean
  setUser: (user: User | null) => void
  setInitialized: (initialized: boolean) => void
  reset: () => void
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  isAuthenticated: false,
  isInitialized: false,
  setUser: (user) => set({ user, isAuthenticated: Boolean(user) }),
  setInitialized: (isInitialized) => set({ isInitialized }),
  reset: () => set({ user: null, isAuthenticated: false }),
}))
