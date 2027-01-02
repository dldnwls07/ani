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
import { IExternalEventRepository } from '@/domain/schedule/repositories/IExternalEventRepository'
import { IScheduleRepository } from '@/domain/schedule/repositories/IScheduleRepository'
import { expandSchedules } from '@/domain/schedule/utils/recurrence'
import { IApiClient } from '@/domain/shared/ports/IApiClient'
import { parseLocalDateString } from '@/domain/shared/localDate'
import { UUID, Result } from '@/domain/shared/types'
import type { MapProvider } from '@/domain/user/entities/User'
import { IWishlistRepository } from '@/domain/wishlist/repositories/IWishlistRepository'

export interface SwapRequest {
  readonly id: RecommendationId
  readonly course: DateCourse
  readonly itemIndex: number
  readonly wish: SwapWish
  readonly answers: CourseAnswers | null
  readonly preferredMap?: MapProvider
}

/** The new place, or why there is none. A use is only counted when a new place is returned. */
export interface SwapOutcome {
  readonly item: DateCourseItem | null
  readonly message: string | null
  readonly swapsLeft: number
}

const MAX_WISHLIST_HINTS = 10

/**
 * The course is saved for both partners, so a private schedule only contributes its times. Titles
 * from a phone calendar stay out too: nobody agreed to send those to the AI.
 */
function toBusyTime(schedule: Schedule) {
  const { startDatetime, endDatetime, scheduleType, title, locationData, isExternal } = schedule
  return scheduleType === 'SHARED' && !isExternal
    ? { startDatetime, endDatetime, title, locationData }
    : { startDatetime, endDatetime }
}

export class DatePlannerUseCase {
  constructor(
    private readonly scheduleRepository: IScheduleRepository,
    private readonly externalEventRepository: IExternalEventRepository,
    private readonly wishlistRepository: IWishlistRepository,
    private readonly apiClient: IApiClient
  ) {}

  /** Without answers the course is made from the day's schedules and saved places alone. */
  async getAIRecommendation(
    coupleId: UUID,
    targetDate: string,
    answers?: CourseAnswers,
    preferredMap?: MapProvider
  ): Promise<Result<Recommendation>> {
    const day = parseLocalDateString(targetDate)
    if (!day) {
      return { data: null, error: '날짜를 다시 골라 주세요.' }
    }

    const dayRange = { start: startOfDay(day), end: addDays(startOfDay(day), 1) }
    const [schedules, external, wishlist] = await Promise.all([
      this.scheduleRepository.findByRange(coupleId, dayRange),
      this.externalEventRepository.findByRange(coupleId, dayRange),
      this.wishlistRepository.findByCoupleId(coupleId),
    ])
    if (schedules.error !== null) {
      return { data: null, error: `일정을 불러오지 못했어요: ${schedules.error}` }
    }
    if (external.error !== null) {
      return { data: null, error: `일정을 불러오지 못했어요: ${external.error}` }
    }
    if (wishlist.error !== null) {
      return { data: null, error: `저장한 장소를 불러오지 못했어요: ${wishlist.error}` }
    }

    // Birthdays and holidays on a phone are all-day, and nobody is busy because of them.
    const timed = external.data.filter(({ isAllDay }) => !isAllDay)
    const { data, error } = await this.apiClient.post<{ data?: Recommendation }>('/api/date-planner', {
      schedules: expandSchedules([...schedules.data, ...timed], dayRange).map(toBusyTime),
      wishlists: wishlist.data.slice(0, MAX_WISHLIST_HINTS),
      targetDate,
      timezoneOffset: day.getTimezoneOffset(),
      answers,
      ...(preferredMap && { preferredMap }),
    })
    if (error || !data?.data) {
      return { data: null, error: error ?? '데이트 코스를 추천하지 못했어요.' }
    }

    return { data: data.data, error: null }
  }

  /** Asks the AI for another place instead of one stop. The rest of the course stays. */
  async swapPlace({
    id,
    course,
    itemIndex,
    wish,
    answers,
    preferredMap,
  }: SwapRequest): Promise<Result<SwapOutcome>> {
    const { data, error } = await this.apiClient.post<{ data?: SwapOutcome }>(
      '/api/date-planner/swap',
      {
        id,
        area: course.area,
        target: course.items[itemIndex],
        others: course.items.filter((_, index) => index !== itemIndex),
        ...wish,
        answers: answers ?? undefined,
        ...(preferredMap && { preferredMap }),
      }
    )
    return error || !data?.data
      ? { data: null, error: error ?? '장소를 바꾸지 못했어요.' }
      : { data: data.data, error: null }
  }
}
