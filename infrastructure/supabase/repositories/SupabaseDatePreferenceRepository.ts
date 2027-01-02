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
  moods?: unknown
  foods?: unknown
  avoid: string
  budget?: unknown
  transport?: unknown
  mood_other?: string | null
  food_other?: string | null
  budget_other?: string | null
  transport_other?: string | null
}

const PREFERENCE_COLUMNS =
  'user_id, moods, foods, avoid, budget, transport, mood_other, food_other, budget_other, transport_other'

export class SupabaseDatePreferenceRepository implements IDatePreferenceRepository {
  constructor(private readonly client: SupabaseClient = supabaseBrowser) {}

  async findVisible(): Promise<Result<SavedDatePreferences[]>> {
    // RLS returns only the caller's row and the partner's.
    return query(
      () => this.client.from('date_preferences').select(PREFERENCE_COLUMNS),
      (rows: PreferenceRow[]) =>
        rows.map((row) => {
          const normalized = {
            moods: row.moods,
            foods: row.foods,
            avoid: row.avoid,
            budget: row.budget,
            transport: row.transport,
            moodOther: row.mood_other ?? '',
            foodOther: row.food_other ?? '',
            budgetOther: row.budget_other ?? '',
            transportOther: row.transport_other ?? '',
          }
          return {
            // A row from another app version may hold codes this one does not know.
            ...toPreferences(parseCourseAnswers(normalized) ?? { ...EMPTY_PREFERENCES, avoid: row.avoid }),
            userId: row.user_id,
          }
        })
    )
  }

  async save(userId: UUID, preferences: DatePreferences): Promise<Result<void>> {
    const clean = toPreferences(preferences)
    return query(
      () =>
        this.client.from('date_preferences').upsert({
          user_id: userId,
          moods: clean.moods,
          foods: clean.foods,
          avoid: clean.avoid,
          budget: clean.budget,
          transport: clean.transport,
          mood_other: clean.moodOther,
          food_other: clean.foodOther,
          budget_other: clean.budgetOther,
          transport_other: clean.transportOther,
          updated_at: new Date().toISOString(),
        }),
      () => undefined
    )
  }
}
