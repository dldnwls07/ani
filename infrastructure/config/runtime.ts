// ============================================================
// Runtime config - Values that differ between the Next.js and Expo clients
// ============================================================
import type { SupabaseClientOptions } from '@supabase/supabase-js'

export interface RuntimeConfig {
  supabaseUrl?: string
  supabaseAnonKey?: string
  /** Origin that serves /api/*. Empty means same-origin (web). */
  apiBaseUrl: string
  /** Where the OAuth provider returns to. Undefined means the current web origin. */
  oauthRedirectUrl?: string
  authOptions?: SupabaseClientOptions<'public'>['auth']
}

let runtimeConfig: RuntimeConfig = {
  // Next.js only inlines NEXT_PUBLIC_* when the full expression is written out.
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  apiBaseUrl: '',
}

/** Must run before the first Supabase or API call. */
export function configureRuntime(overrides: Partial<RuntimeConfig>): void {
  runtimeConfig = { ...runtimeConfig, ...overrides }
}

export function getRuntimeConfig(): RuntimeConfig {
  return runtimeConfig
}
