import AsyncStorage from '@react-native-async-storage/async-storage'
import * as Crypto from 'expo-crypto'
import * as Linking from 'expo-linking'
import { Alert, Platform } from 'react-native'
import { configureRuntime } from '@/infrastructure/config/runtime'
import { secureSessionStorage } from './secureSessionStorage'

if (Platform.OS !== 'web') {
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
  // Shared stores report background failures with alert().
  globalThis.alert = (message?: unknown) => Alert.alert('우리사이', String(message ?? ''))
}

configureRuntime({
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL,
  supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
  apiBaseUrl: (process.env.EXPO_PUBLIC_API_BASE_URL ?? '').replace(/\/+$/, ''),
  oauthRedirectUrl: Linking.createURL('auth/callback'),
  authOptions: {
    // The browser preview has no Keychain.
    storage: Platform.OS === 'web' ? AsyncStorage : secureSessionStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
    flowType: 'pkce',
  },
})
