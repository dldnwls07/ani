import type { SupabaseClient } from '@supabase/supabase-js'
import { supabaseBrowser } from '../client'
import { query } from '../query'
import { ICourseUsageRepository } from '@/domain/course/repositories/ICourseUsageRepository'
import { Result, UUID } from '@/domain/shared/types'

export class SupabaseCourseUsageRepository implements ICourseUsageRepository {
  constructor(private readonly client: SupabaseClient = supabaseBrowser) {}

  async countOn(userId: UUID, day: string): Promise<Result<number>> {
    return query(
      () =>
        this.client
          .from('course_usage')
          .select('used_count')
          .eq('user_id', userId)
          .eq('used_on', day)
          .maybeSingle(),
      (row: { used_count: number } | null) => row?.used_count ?? 0
    )
  }
}
