// ============================================================
// Supabase Client - Infrastructure layer
// Lazy-initialized client configured via runtime.ts
// ============================================================
import { createClient, SupabaseClient } from '@supabase/supabase-js'
import { getRuntimeConfig, RuntimeConfig } from '@/infrastructure/config/runtime'

let current: { client: SupabaseClient; config: Readonly<RuntimeConfig> } | null = null

/** The library's own default, spelled out so that removeStoredSession() deletes the same entry. */
const sessionKey = ({ supabaseUrl, authOptions }: Readonly<RuntimeConfig>): string =>
  authOptions?.storageKey ?? `sb-${new URL(supabaseUrl ?? '').hostname.split('.')[0]}-auth-token`

/** auth.signOut() keeps the session on the device when the server does not answer. This does not ask it. */
export async function removeStoredSession(): Promise<void> {
  const config = getRuntimeConfig()
  const storage = config.authOptions?.storage
  if (!storage) throw new Error('No session storage is configured.')
  const key = sessionKey(config)
  await Promise.all([key, `${key}-code-verifier`, `${key}-user`].map((name) => storage.removeItem(name)))
}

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
  const client = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { ...authOptions, storageKey: sessionKey(config) },
  })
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
