import type { DatePreferences, SavedDatePreferences } from '@/domain/course/entities/CourseAnswers'
import { Result, UUID } from '@/domain/shared/types'

export interface IDatePreferenceRepository {
  /** The caller's own row and, once coupled, the partner's. */
  findVisible(): Promise<Result<readonly SavedDatePreferences[]>>
  save(userId: UUID, preferences: DatePreferences): Promise<Result<void>>
}
