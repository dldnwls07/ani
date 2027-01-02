import AsyncStorage from '@react-native-async-storage/async-storage'
import * as Crypto from 'expo-crypto'
import { configureRuntime } from '@/infrastructure/config/runtime'
import { deviceCalendar } from './deviceCalendar'
import { deviceReminders } from './deviceReminders'
import { oauthRedirectUrl } from './oauthRedirectUrl'
import { secureSessionStorage } from './secureSessionStorage'

// Hermes has no Web Crypto. Invite codes need getRandomValues, and Supabase falls back to
// an unhashed PKCE challenge when subtle.digest is missing.
Object.defineProperty(globalThis, 'crypto', {
  configurable: true,
  value: {
    getRandomValues: Crypto.getRandomValues,
    randomUUID: Crypto.randomUUID,
    subtle: { digest: Crypto.digest },
  },
})

configureRuntime({
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL,
  supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
  apiBaseUrl: (process.env.EXPO_PUBLIC_API_BASE_URL ?? '').replace(/\/+$/, ''),
  oauthRedirectUrl,
  reminderScheduler: deviceReminders,
  deviceCalendar,
  deviceStorage: AsyncStorage,
  authOptions: {
    storage: secureSessionStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
    flowType: 'pkce',
  },
})
