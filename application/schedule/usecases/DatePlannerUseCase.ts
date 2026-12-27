// ============================================================
// DatePlannerUseCase - AI Date Planner UseCase
// ============================================================
import { supabaseBrowser } from '@/infrastructure/supabase/client'
import { UUID, Result } from '@/domain/shared/types'

export interface DateCourseItem {
  time: string
  endTime?: string
  place: string
  recommendation: string
  category: string
  isAI?: boolean
  address?: string
  mapUrl?: string
  source?: 'naver' | 'kakao'
  verified?: boolean
}

export interface DateCourse {
  title: string
  description: string
  items: DateCourseItem[]
  reason: string
  verified?: boolean
}

export class DatePlannerUseCase {
  async getAIRecommendation(coupleId: UUID, targetDate: string): Promise<Result<DateCourse>> {
    try {
      const { data: sessionData, error: sessionError } = await supabaseBrowser.auth.getSession()
      const accessToken = sessionData?.session?.access_token
      if (sessionError || !accessToken) {
        return { data: null, error: '로그인이 필요합니다.' }
      }

      const [year, month, day] = targetDate.split('-').map(Number)
      const dayStart = new Date(year, month - 1, day, 0, 0, 0, 0)
      const dayEnd = new Date(year, month - 1, day, 23, 59, 59, 999)

      const { data: schedules, error: scheduleError } = await supabaseBrowser
        .from('schedules')
        .select('*')
        .eq('couple_id', coupleId)
        .lte('start_datetime', dayEnd.toISOString())
        .gte('end_datetime', dayStart.toISOString())

      if (scheduleError) {
        return { data: null, error: `일정 조회 실패: ${scheduleError.message}` }
      }

      const { data: wishlists, error: wishlistError } = await supabaseBrowser
        .from('wishlists')
        .select('*')
        .eq('couple_id', coupleId)
        .limit(10)

      if (wishlistError) {
        return { data: null, error: `위시리스트 조회 실패: ${wishlistError.message}` }
      }

      const timezoneOffset = new Date().getTimezoneOffset()

      const response = await fetch('/api/date-planner', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          schedules: schedules || [],
          wishlists: wishlists || [],
          targetDate,
          timezoneOffset,
        }),
      })

      const result = (await response.json().catch(() => ({}))) as {
        data?: DateCourse
        meta?: { verified?: boolean }
        error?: string
        details?: string
      }

      if (!response.ok || result.error || !result.data) {
        const msg = result.error
          ? result.details
            ? `${result.error} (${result.details})`
            : result.error
          : '데이트 코스 추천에 실패했습니다.'
        return { data: null, error: msg }
      }

      return {
        data: {
          ...result.data,
          verified: result.meta?.verified === true,
        },
        error: null,
      }
    } catch (e: unknown) {
      return { data: null, error: e instanceof Error ? e.message : 'Unknown error' }
    }
  }
}

export const datePlannerUseCase = new DatePlannerUseCase()
