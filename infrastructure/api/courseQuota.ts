import {
  DAILY_COURSE_LIMIT,
  SWAPS_PER_RECOMMENDATION,
} from '@/domain/course/entities/CourseAnswers'
import type { RecommendationId } from '@/domain/course/entities/DateCourse'
import { getQuotaDay } from '@/domain/course/utils/quotaDay'
import { PlannerError } from '@/infrastructure/ai/plannerError'
import { createServerClient } from '@/infrastructure/supabase/serverClient'

/**
 * Checks and consumes course quotas in the database as the signed-in user.
 * Read checks run before any paid AI call; `take*` writes only after a valid result is ready.
 * `take*` returns `-1` when no quota was left to consume.
 */
export interface CourseQuota {
  getRecommendationLeft(token: string): Promise<number>
  takeRecommendation(token: string): Promise<{ day: string; left: number }>
  getSwapLeft(token: string, id: RecommendationId): Promise<number>
  takeSwap(token: string, id: RecommendationId): Promise<number>
}

function requireClient(token: string) {
  const client = createServerClient(token)
  if (!client) throw new Error('Supabase is not configured.')
  return client
}

async function callAsUser(token: string, name: string, args?: object): Promise<unknown> {
  const { data, error } = await requireClient(token).rpc(name, args)
  if (error) throw new Error(error.message)
  return data
}

export const databaseCourseQuota: CourseQuota = {
  async getRecommendationLeft(token) {
    const { data, error } = await requireClient(token)
      .from('course_usage')
      .select('used_count')
      .eq('used_on', getQuotaDay())
      .maybeSingle()
    if (error) throw new Error(error.message)
    if (data === null) return DAILY_COURSE_LIMIT
    if (!Number.isInteger(data.used_count)) throw new Error('Unexpected quota response.')
    return Math.max(0, DAILY_COURSE_LIMIT - data.used_count)
  },

  async takeRecommendation(token) {
    const data = (await callAsUser(token, 'consume_course_quota')) as {
      day?: unknown
      left?: unknown
    } | null
    if (typeof data?.day !== 'string' || !Number.isInteger(data.left)) {
      throw new Error('Unexpected quota response.')
    }
    return { day: data.day, left: data.left as number }
  },

  async getSwapLeft(token, { day, number }) {
    if (
      day < getQuotaDay(-1) ||
      !Number.isInteger(number) ||
      number < 1 ||
      number > DAILY_COURSE_LIMIT
    ) {
      return 0
    }
    const { data, error } = await requireClient(token)
      .from('course_usage')
      .select('used_count, swap_counts')
      .eq('used_on', day)
      .maybeSingle()
    if (error) throw new Error(error.message)
    if (data === null) return 0
    if (!Number.isInteger(data.used_count) || !Array.isArray(data.swap_counts)) {
      throw new Error('Unexpected quota response.')
    }
    if (number > data.used_count) return 0
    const used = data.swap_counts[number - 1]
    if (!Number.isInteger(used)) throw new Error('Unexpected quota response.')
    return Math.max(0, SWAPS_PER_RECOMMENDATION - used)
  },

  async takeSwap(token, { day, number }) {
    const left = await callAsUser(token, 'consume_course_swap', { p_day: day, p_number: number })
    if (!Number.isInteger(left)) throw new Error('Unexpected quota response.')
    return left as number
  },
}

/** The model is only called when the remaining quota could be checked or counted. */
export function throwQuotaUnavailable(error: unknown): never {
  console.error('[CourseQuota] Check failed:', error)
  throw new PlannerError('남은 횟수를 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.', 503)
}
