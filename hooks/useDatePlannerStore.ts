import { create } from 'zustand'
import { format } from 'date-fns'
import type { DateCourse } from '@/application/schedule/usecases/DatePlannerUseCase'
import { datePlannerUseCase } from '@/infrastructure/di/usecases'
import { UUID } from '@/domain/shared/types'

interface DatePlannerState {
  isGenerating: boolean
  isVerified: boolean
  result: DateCourse | null
  /** Why the last course could not be made. Kept until dismissed, as the sheet is closed by then. */
  error: string | null
  targetDate: string | null
  isModalOpen: boolean
  
  openModal: (date?: string) => void
  closeModal: () => void
  openResultModal: () => void
  generate: (coupleId: UUID, date: string) => Promise<void>
  clear: () => void
}

export const useDatePlannerStore = create<DatePlannerState>((set) => ({
  isGenerating: false,
  isVerified: false,
  result: null,
  error: null,
  targetDate: null,
  isModalOpen: false,

  openModal: (date) => set((state) => ({ 
    isModalOpen: true, 
    targetDate: date || state.targetDate || format(new Date(), 'yyyy-MM-dd') 
  })),
  
  closeModal: () => set({ isModalOpen: false }),

  // Opens the result modal from the floating overlay notification
  openResultModal: () => set({ isModalOpen: true }),

  generate: async (coupleId, date) => {
    // Start background generation: show loading state and clear prior result
    set({ isGenerating: true, targetDate: date, result: null, error: null, isVerified: false, isModalOpen: false })
    
    try {
      const { data, error } = await datePlannerUseCase.getAIRecommendation(coupleId, date)
      if (!error && data) {
        set({ isGenerating: false, result: data, isVerified: data.verified === true })
      } else {
        set({ isGenerating: false, error: error || '데이트 코스를 만들지 못했습니다.' })
      }
    } catch (e) {
      console.error(e)
      set({ isGenerating: false, error: '데이트 코스를 만들지 못했습니다.' })
    }
  },

  clear: () => set({ isGenerating: false, result: null, error: null, targetDate: null, isVerified: false, isModalOpen: false })
}))
