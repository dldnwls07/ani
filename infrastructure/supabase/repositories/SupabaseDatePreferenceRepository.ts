import { supabaseBrowser } from '../client'
import {
  DatePreferences,
  EMPTY_PREFERENCES,
  parseCourseAnswers,
  SavedDatePreferences,
  toPreferences,
} from '@/domain/course/entities/CourseAnswers'
import { IDatePreferenceRepository } from '@/domain/course/repositories/IDatePreferenceRepository'
import { Result, UUID } from '@/domain/shared/types'

export class SupabaseDatePreferenceRepository implements IDatePreferenceRepository {
  async findVisible(): Promise<Result<SavedDatePreferences[]>> {
    // RLS returns only the caller's row and the partner's.
    const { data, error } = await supabaseBrowser
      .from('date_preferences')
      .select('user_id, moods, foods, avoid, budget, transport')
    if (error) return { data: null, error: error.message }

    return {
      data: (data ?? []).map((row) => ({
        // A row from another app version may hold codes this one does not know.
        ...toPreferences(parseCourseAnswers(row) ?? { ...EMPTY_PREFERENCES, avoid: row.avoid }),
        userId: row.user_id,
      })),
      error: null,
    }
  }

  async save(userId: UUID, preferences: DatePreferences): Promise<Result<void>> {
    const { error } = await supabaseBrowser.from('date_preferences').upsert({
      user_id: userId,
      ...toPreferences(preferences),
      updated_at: new Date().toISOString(),
    })
    return { data: null, error: error?.message ?? null }
  }
}
