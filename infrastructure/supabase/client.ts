// ============================================================
// Supabase Client - Infrastructure layer
// Lazy-initialized browser client
// ============================================================
import { createClient, SupabaseClient } from '@supabase/supabase-js'
import { getRuntimeConfig, RuntimeConfig } from '@/infrastructure/config/runtime'

let current: { client: SupabaseClient; config: Readonly<RuntimeConfig> } | null = null

function getSupabaseBrowser(): SupabaseClient {
  const config = getRuntimeConfig()
  if (current?.config === config) return current.client

  const { supabaseUrl, supabaseAnonKey, authOptions } = config
  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error('Supabase 환경 변수가 없습니다. .env.local을 확인하세요.')
  }
  // Listeners stay on the old client, so configuring this late is a mistake worth noticing.
  if (current) {
    console.warn('[supabase] The runtime configuration changed after the client was in use.')
    void current.client.auth.stopAutoRefresh()
  }
  const client = createClient(
    supabaseUrl,
    supabaseAnonKey,
    authOptions ? { auth: authOptions } : undefined
  )
  current = { client, config }
  return client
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
