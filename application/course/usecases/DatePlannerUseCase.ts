// ============================================================
// DatePlannerUseCase - AI date course recommendation (Pure Application layer)
// ============================================================
import { addDays, startOfDay } from 'date-fns'
import type { CourseAnswers } from '@/domain/course/entities/CourseAnswers'
import type {
  DateCourse,
  DateCourseItem,
  Recommendation,
  RecommendationId,
  SwapWish,
} from '@/domain/course/entities/DateCourse'
import { Schedule } from '@/domain/schedule/entities/Schedule'
import { IScheduleRepository } from '@/domain/schedule/repositories/IScheduleRepository'
import { expandSchedules } from '@/domain/schedule/utils/recurrence'
import { doesScheduleOverlapDay } from '@/domain/schedule/utils/scheduleDate'
import { IApiClient } from '@/domain/shared/ports/IApiClient'
import { parseLocalDateString } from '@/domain/shared/localDate'
import { UUID, Result } from '@/domain/shared/types'
import { IWishlistRepository } from '@/domain/wishlist/repositories/IWishlistRepository'

export interface SwapRequest {
  id: RecommendationId
  course: DateCourse
  itemIndex: number
  wish: SwapWish
  answers: CourseAnswers | null
}

/** The new place, or why there is none. A use is counted either way. */
export interface SwapOutcome {
  item: DateCourseItem | null
  message: string | null
  swapsLeft: number
}

const MAX_WISHLIST_HINTS = 10

/** The course is saved for both partners, so a private schedule only contributes its times. */
function toBusyTime({ startDatetime, endDatetime, scheduleType, title, locationData }: Schedule) {
  return scheduleType === 'SHARED'
    ? { startDatetime, endDatetime, title, locationData }
    : { startDatetime, endDatetime }
}

export class DatePlannerUseCase {
  constructor(
    private readonly scheduleRepository: IScheduleRepository,
    private readonly wishlistRepository: IWishlistRepository,
    private readonly apiClient: IApiClient
  ) {}

  /** Without answers the course is made from the day's schedules and saved places alone. */
  async getAIRecommendation(
    coupleId: UUID,
    targetDate: string,
    answers?: CourseAnswers
  ): Promise<Result<Recommendation>> {
    const day = parseLocalDateString(targetDate)
    if (!day) {
      return { data: null, error: '올바른 날짜를 선택해 주세요.' }
    }

    const dayRange = { start: startOfDay(day), end: addDays(startOfDay(day), 1) }
    const [schedules, wishlist] = await Promise.all([
      this.scheduleRepository.findByRange(coupleId, dayRange),
      this.wishlistRepository.findByCoupleId(coupleId),
    ])
    if (schedules.error) {
      return { data: null, error: `일정 조회 실패: ${schedules.error}` }
    }
    if (wishlist.error) {
      return { data: null, error: `저장한 장소 조회 실패: ${wishlist.error}` }
    }

    const { data, error } = await this.apiClient.post<{ data?: Recommendation }>('/api/date-planner', {
      schedules: expandSchedules(schedules.data ?? [], dayRange)
        .filter((s) => doesScheduleOverlapDay(s, day))
        .map(toBusyTime),
      wishlists: (wishlist.data ?? []).slice(0, MAX_WISHLIST_HINTS),
      targetDate,
      timezoneOffset: day.getTimezoneOffset(),
      answers,
    })
    if (error || !data?.data) {
      return { data: null, error: error ?? '데이트 코스 추천에 실패했습니다.' }
    }

    return { data: data.data, error: null }
  }

  /** Asks the AI for another place instead of one stop. The rest of the course stays. */
  async swapPlace({ id, course, itemIndex, wish, answers }: SwapRequest): Promise<Result<SwapOutcome>> {
    const { data, error } = await this.apiClient.post<{ data?: SwapOutcome }>(
      '/api/date-planner/swap',
      {
        id,
        area: course.area,
        target: course.items[itemIndex],
        others: course.items.filter((_, index) => index !== itemIndex),
        ...wish,
        answers: answers ?? undefined,
      }
    )
    return error || !data?.data
      ? { data: null, error: error ?? '장소를 바꾸지 못했습니다.' }
      : { data: data.data, error: null }
  }
}
