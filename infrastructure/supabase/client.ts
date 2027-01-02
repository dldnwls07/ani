// ============================================================
// Supabase Client - Infrastructure layer
// Lazy-initialized client configured via runtime.ts
// ============================================================
import { createClient, SupabaseClient } from '@supabase/supabase-js'
import { getRuntimeConfig } from '@/infrastructure/config/runtime'

let browserClientInstance: SupabaseClient | null = null

export function getSupabaseBrowser(): SupabaseClient {
  if (!browserClientInstance) {
    const { supabaseUrl, supabaseAnonKey, authOptions } = getRuntimeConfig()
    if (!supabaseUrl || !supabaseAnonKey) {
      throw new Error('Supabase 환경 변수가 없습니다. .env.local을 확인하세요.')
    }
    browserClientInstance = createClient(
      supabaseUrl,
      supabaseAnonKey,
      authOptions ? { auth: authOptions } : undefined
    )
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
