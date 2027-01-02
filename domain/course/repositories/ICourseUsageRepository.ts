import { Result, UUID } from '@/domain/shared/types'

export interface ICourseUsageRepository {
  /** `day` is YYYY-MM-DD in Korean time, the clock the daily limit follows. */
  countOn(userId: UUID, day: string): Promise<Result<number>>
}
