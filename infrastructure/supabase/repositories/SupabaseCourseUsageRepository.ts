import { supabaseBrowser } from '../client'
import { ICourseUsageRepository } from '@/domain/course/repositories/ICourseUsageRepository'
import { Result, UUID } from '@/domain/shared/types'

export class SupabaseCourseUsageRepository implements ICourseUsageRepository {
  async countOn(userId: UUID, day: string): Promise<Result<number>> {
    const { data, error } = await supabaseBrowser
      .from('course_usage')
      .select('used_count')
      .eq('user_id', userId)
      .eq('used_on', day)
      .maybeSingle()
    return error ? { data: null, error: error.message } : { data: data?.used_count ?? 0, error: null }
  }
}
