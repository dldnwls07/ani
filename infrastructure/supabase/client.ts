// ============================================================
// Supabase Client - Infrastructure layer
// Lazy-initialized browser client and server client factory
// ============================================================
import { createClient, SupabaseClient } from '@supabase/supabase-js'

function getRequiredEnv(): { url: string; anonKey: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!url || !anonKey) {
    throw new Error('Supabase 환경 변수가 없습니다. .env.local을 확인하세요.')
  }

  return { url, anonKey }
}

let browserClientInstance: SupabaseClient | null = null

export function getSupabaseBrowser(): SupabaseClient {
  if (!browserClientInstance) {
    const { url, anonKey } = getRequiredEnv()
    browserClientInstance = createClient(url, anonKey)
  }
  return browserClientInstance
}

// Lazy proxy so module import during build or unit tests does not throw when env vars are unset.
export const supabaseBrowser: SupabaseClient = new Proxy({} as SupabaseClient, {
  get(_target, prop) {
    if (prop === 'then' || prop === Symbol.toStringTag) {
      return undefined
    }
    const client = getSupabaseBrowser()
    const value = Reflect.get(client, prop, client)
    return typeof value === 'function' ? value.bind(client) : value
  },
})

// Server Component / Route Handler client factory
export const createServerClient = (): SupabaseClient => {
  const { url, anonKey } = getRequiredEnv()
  return createClient(
    url,
    process.env.SUPABASE_SERVICE_ROLE_KEY ?? anonKey,
    { auth: { persistSession: false } }
  )
}
