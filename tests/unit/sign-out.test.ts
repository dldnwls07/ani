import { beforeEach, expect, it, vi } from 'vitest'
import { configureRuntime } from '@/infrastructure/config/runtime'
import { SupabaseAuthRepository } from '@/infrastructure/supabase/repositories/SupabaseAuthRepository'

const KEY = 'sb-localhost-auth-token'
const stored = new Map<string, string>()

beforeEach(() => {
  stored.clear()
  configureRuntime({
    supabaseUrl: 'http://localhost:1',
    supabaseAnonKey: 'test',
    authOptions: {
      autoRefreshToken: false,
      persistSession: true,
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
    KEY,
    JSON.stringify({
      access_token: 'a.b.c',
      refresh_token: 'r',
      token_type: 'bearer',
      expires_in: 3600,
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      user,
    })
  )
})

// useSignOut keeps the user signed in on this error; the saved session is still there.
it('reports a failed sign-out while the session is still stored', async () => {
  const { error } = await new SupabaseAuthRepository().signOut()
  expect(error).not.toBeNull()
  expect(stored.has(KEY)).toBe(true)
})

it('forgets the session on the device when the server cannot end it', async () => {
  const repository = new SupabaseAuthRepository()
  expect((await repository.getSession()).data?.user.id).toBe('u')
  expect((await repository.forgetSession()).error).toBeNull()
  expect(stored.size).toBe(0)
  expect(await repository.getSession()).toEqual({ data: null, error: null })
})
