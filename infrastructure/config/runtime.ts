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

let runtimeConfig: Readonly<RuntimeConfig> = Object.freeze({
  // Next.js only inlines NEXT_PUBLIC_* when the full expression is written out.
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  apiBaseUrl: '',
})

/** Meant to run once at start. The Supabase client is built again when it runs later than that. */
export function configureRuntime(overrides: Partial<RuntimeConfig>): void {
  runtimeConfig = Object.freeze({ ...runtimeConfig, ...overrides })
}

export function getRuntimeConfig(): Readonly<RuntimeConfig> {
  return runtimeConfig
}
