import {
  DAILY_COURSE_LIMIT,
  DatePreferences,
  EMPTY_PREFERENCES,
  toPreferences,
} from '@/domain/course/entities/CourseAnswers'
import { ICourseUsageRepository } from '@/domain/course/repositories/ICourseUsageRepository'
import { IDatePreferenceRepository } from '@/domain/course/repositories/IDatePreferenceRepository'
import { toWallClock } from '@/domain/shared/timeZone'
import { Result, UUID } from '@/domain/shared/types'

export interface CourseSetup {
  /** The user's answers from last time. */
  readonly preferences: DatePreferences
  readonly partnerAvoid: string
  /** Courses the account can still ask for today. */
  readonly remaining: number
}

/** The database counts a day in Korean time, wherever the phone is. */
const getQuotaDay = () => toWallClock(new Date(), 'Asia/Seoul').toISOString().slice(0, 10)

/** What the questions need before they are asked, and what is kept of the answers. */
export class CourseSurveyUseCase {
  constructor(
    private readonly preferenceRepository: IDatePreferenceRepository,
    private readonly usageRepository: ICourseUsageRepository
  ) {}

  async prepare(userId: UUID): Promise<Result<CourseSetup>> {
    const [saved, used] = await Promise.all([
      this.preferenceRepository.findVisible(),
      this.usageRepository.countOn(userId, getQuotaDay()),
    ])
    if (saved.error !== null) return saved
    if (used.error !== null) return used

    const own = saved.data.find((row) => row.userId === userId)
    const partner = saved.data.find((row) => row.userId !== userId)
    return {
      data: {
        preferences: own ? toPreferences(own) : EMPTY_PREFERENCES,
        partnerAvoid: partner?.avoid ?? '',
        remaining: Math.max(0, DAILY_COURSE_LIMIT - used.data),
      },
      error: null,
    }
  }

  savePreferences(userId: UUID, answers: DatePreferences): Promise<Result<void>> {
    return this.preferenceRepository.save(userId, toPreferences(answers))
  }
}
