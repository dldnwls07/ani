import { create } from 'zustand'
import { Couple } from '@/domain/couple/entities/Couple'
import { User } from '@/domain/user/entities/User'

interface CoupleState {
  couple: Couple | null
  partner: User | null
  setCouple: (couple: Couple | null) => void
  setPartner: (partner: User | null) => void
  reset: () => void
}

export const useCoupleStore = create<CoupleState>((set) => ({
  couple: null,
  partner: null,
  setCouple: (couple) => set({ couple }),
  setPartner: (partner) => set({ partner }),
  reset: () => set({ couple: null, partner: null }),
}))
