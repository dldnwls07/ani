import { createServerClient } from '@/infrastructure/supabase/serverClient'

/** Takes one of the account's courses for today. Returns how many are left, or -1 if none was. */
export type QuotaConsumer = (token: string) => Promise<number>

/** Runs as the signed-in user, so the database counts for whoever owns the token. */
async function consumeInDatabase(token: string): Promise<number> {
  const client = createServerClient(token)
  if (!client) throw new Error('Supabase is not configured.')
  const { data, error } = await client.rpc('consume_course_quota')
  if (error) throw new Error(error.message)
  if (typeof data !== 'number') throw new Error('Unexpected quota response.')
  return data
}

let activeConsumer: QuotaConsumer = consumeInDatabase

export function setQuotaConsumerForTesting(consumer: QuotaConsumer | null): void {
  activeConsumer = consumer ?? consumeInDatabase
}

export function consumeCourseQuota(token: string): Promise<number> {
  return activeConsumer(token)
}
