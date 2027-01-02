// ============================================================
// Runtime config - Environment values injected by the mobile app (and tests)
// ============================================================
import type { SupabaseClientOptions } from '@supabase/supabase-js'
import { IDeviceCalendar } from '@/domain/schedule/ports/IDeviceCalendar'
import { IReminderScheduler } from '@/domain/schedule/ports/IReminderScheduler'
import { IDeviceStorage } from '@/domain/shared/ports/IDeviceStorage'

export interface RuntimeConfig {
  supabaseUrl?: string
  supabaseAnonKey?: string
  /** Origin that serves /api/* (the Next.js API server). */
  apiBaseUrl: string
  /** Deep-link URL where the OAuth provider returns to (e.g. couplecalendar://auth/callback). */
  oauthRedirectUrl?: string
  authOptions?: SupabaseClientOptions<'public'>['auth']
  /** Shows alerts on the device. Does nothing unless the app brings one. */
  reminderScheduler: IReminderScheduler
  /** Null where the app cannot reach the calendar of the phone. */
  deviceCalendar: IDeviceCalendar | null
  deviceStorage: IDeviceStorage
}

let runtimeConfig: Readonly<RuntimeConfig> = Object.freeze({
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  apiBaseUrl: '',
  reminderScheduler: { requestPermission: async () => false, replaceAll: async () => {} },
  deviceCalendar: null,
  deviceStorage: { getItem: async () => null, setItem: async () => {} },
})

/** Meant to run once at start. The Supabase client is built again when it runs later than that. */
export function configureRuntime(overrides: Partial<RuntimeConfig>): void {
  runtimeConfig = Object.freeze({ ...runtimeConfig, ...overrides })
}

export function getRuntimeConfig(): Readonly<RuntimeConfig> {
  return runtimeConfig
}
