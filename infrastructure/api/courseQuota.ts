import { createClient } from '@supabase/supabase-js'

/** Takes one of the account's courses for today. Returns how many are left, or -1 if none was. */
export type QuotaConsumer = (token: string) => Promise<number>

/** Runs as the signed-in user, so the database counts for whoever owns the token. */
async function consumeInDatabase(token: string): Promise<number> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !anonKey) throw new Error('Supabase is not configured.')

  const client = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  })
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
