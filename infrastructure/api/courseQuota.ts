import type { RecommendationId } from '@/domain/course/entities/DateCourse'
import { createServerClient } from '@/infrastructure/supabase/serverClient'

/** Counts in the database as the signed-in user. `left` is -1 when none was left to take. */
export interface CourseQuota {
  takeRecommendation(token: string): Promise<{ day: string; left: number }>
  takeSwap(token: string, id: RecommendationId): Promise<number>
}

async function callAsUser(token: string, name: string, args?: object): Promise<unknown> {
  const client = createServerClient(token)
  if (!client) throw new Error('Supabase is not configured.')
  const { data, error } = await client.rpc(name, args)
  if (error) throw new Error(error.message)
  return data
}

const databaseQuota: CourseQuota = {
  async takeRecommendation(token) {
    const data = (await callAsUser(token, 'consume_course_quota')) as {
      day?: unknown
      left?: unknown
    } | null
    if (typeof data?.day !== 'string' || typeof data.left !== 'number') {
      throw new Error('Unexpected quota response.')
    }
    return { day: data.day, left: data.left }
  },

  async takeSwap(token, { day, number }) {
    const left = await callAsUser(token, 'consume_course_swap', { p_day: day, p_number: number })
    if (typeof left !== 'number') throw new Error('Unexpected quota response.')
    return left
  },
}

let activeQuota = databaseQuota

export function setCourseQuotaForTesting(quota: CourseQuota | null): void {
  activeQuota = quota ?? databaseQuota
}

export const getCourseQuota = (): CourseQuota => activeQuota
