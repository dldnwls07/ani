// ============================================================
// Runtime config - Environment values injected by the mobile app (and tests)
// ============================================================
import type { SupabaseClientOptions } from '@supabase/supabase-js'

export interface RuntimeConfig {
  supabaseUrl?: string
  supabaseAnonKey?: string
  /** Origin that serves /api/* (the Next.js API server). */
  apiBaseUrl: string
  /** Deep-link URL where the OAuth provider returns to (e.g. couplecalendar://auth/callback). */
  oauthRedirectUrl?: string
  authOptions?: SupabaseClientOptions<'public'>['auth']
}

let runtimeConfig: RuntimeConfig = {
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
