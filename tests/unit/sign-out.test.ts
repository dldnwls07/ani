import { afterEach, expect, it, vi } from 'vitest'
import { configureRuntime } from '@/infrastructure/config/runtime'
import { SupabaseAuthRepository } from '@/infrastructure/supabase/repositories/SupabaseAuthRepository'

afterEach(() => vi.unstubAllGlobals())

// useSignOut keeps the user signed in on this error; the saved session is still there.
it('reports a failed sign-out while the session is still stored', async () => {
  const stored = new Map<string, string>()
  configureRuntime({
    supabaseUrl: 'http://localhost:1',
    supabaseAnonKey: 'test',
    authOptions: {
      autoRefreshToken: false,
      persistSession: true,
      storageKey: 'session',
      storage: {
        getItem: (key) => stored.get(key) ?? null,
        setItem: (key, value) => void stored.set(key, value),
        removeItem: (key) => void stored.delete(key),
      },
    },
  })
  // A 5xx that is not retryable, so the refresh fails at once instead of backing off.
  vi.stubGlobal('fetch', async () => Response.json({ msg: 'down' }, { status: 500 }))
  const user = { id: 'u', aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '' }
  stored.set(
    'session',
    JSON.stringify({
      access_token: 'a.b.c',
      refresh_token: 'r',
      token_type: 'bearer',
      expires_in: 3600,
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      user,
    })
  )

  const { error } = await new SupabaseAuthRepository().signOut()
  expect(error).not.toBeNull()
  expect(stored.has('session')).toBe(true)
})
