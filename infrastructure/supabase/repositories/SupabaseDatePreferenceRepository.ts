import type { SupabaseClient } from '@supabase/supabase-js'
import { supabaseBrowser } from '../client'
import { query } from '../query'
import {
  DatePreferences,
  EMPTY_PREFERENCES,
  parseCourseAnswers,
  SavedDatePreferences,
  toPreferences,
} from '@/domain/course/entities/CourseAnswers'
import { IDatePreferenceRepository } from '@/domain/course/repositories/IDatePreferenceRepository'
import { Result, UUID } from '@/domain/shared/types'

interface PreferenceRow {
  user_id: string
  avoid: string
}

export class SupabaseDatePreferenceRepository implements IDatePreferenceRepository {
  constructor(private readonly client: SupabaseClient = supabaseBrowser) {}

  async findVisible(): Promise<Result<SavedDatePreferences[]>> {
    // RLS returns only the caller's row and the partner's.
    return query(
      () =>
        this.client.from('date_preferences').select('user_id, moods, foods, avoid, budget, transport'),
      (rows: PreferenceRow[]) =>
        rows.map((row) => ({
          // A row from another app version may hold codes this one does not know.
          ...toPreferences(parseCourseAnswers(row) ?? { ...EMPTY_PREFERENCES, avoid: row.avoid }),
          userId: row.user_id,
        }))
    )
  }

  async save(userId: UUID, preferences: DatePreferences): Promise<Result<void>> {
    return query(
      () =>
        this.client.from('date_preferences').upsert({
          user_id: userId,
          ...toPreferences(preferences),
          updated_at: new Date().toISOString(),
        }),
      () => undefined
    )
  }
}
