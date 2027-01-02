import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { verifySupabaseToken } from '@/infrastructure/api/authGuard'
import { createRateLimiter } from '@/infrastructure/api/rateLimiter'

describe('createRateLimiter', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  it('counts each key for itself and starts over after the window', () => {
    const limiter = createRateLimiter()
    const take = (key: string) => limiter.take(key, { limit: 2, windowMs: 10_000 })
    expect([take('a'), take('a'), take('b')]).toEqual([null, null, null])
    vi.advanceTimersByTime(4_000)
    expect(take('a')).toBe(6)
    vi.advanceTimersByTime(6_000)
    expect(take('a')).toBeNull()
  })

  it('lets nothing through with a limit of zero', () => {
    expect(createRateLimiter().take('a', { limit: 0, windowMs: 1_000 })).toBe(1)
  })
})

describe('verifySupabaseToken', () => {
  const answer = (status: number, body: object) => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://db.example.com')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon-key')
    vi.stubGlobal('fetch', async () => Response.json(body, { status }))
  }

  it('knows a valid login', async () => {
    answer(200, { id: 'user-1' })
    await expect(verifySupabaseToken('token')).resolves.toEqual({ id: 'user-1' })
  })

  it('turns away a login the server refuses', async () => {
    answer(403, { code: 'bad_jwt', message: 'invalid JWT' })
    await expect(verifySupabaseToken('token')).resolves.toBeNull()
  })

  it.each([429, 500, 503])('does not call a login invalid because of a %i', async (status) => {
    answer(status, { message: 'try later' })
    await expect(verifySupabaseToken('token')).rejects.toBeDefined()
  })

  it('does not call a login invalid when the server is not set up', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '')
    await expect(verifySupabaseToken('token')).rejects.toThrow(/not configured/)
  })
})
