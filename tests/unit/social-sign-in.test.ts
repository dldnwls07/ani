import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readOAuthCode } from '@/hooks/useAuthForm'
import { supabaseBrowser } from '@/infrastructure/supabase/client'
import { configureRuntime } from '@/infrastructure/config/runtime'
import { SupabaseAuthRepository } from '@/infrastructure/supabase/repositories/SupabaseAuthRepository'

describe('readOAuthCode', () => {
  it('returns the code, and null when the person backs out', () => {
    expect(readOAuthCode({ code: 'abc' })).toEqual({ data: 'abc', error: null })
    const backedOut = { data: null, error: null }
    expect(readOAuthCode({ error: 'access_denied', error_description: 'User denied' })).toEqual(backedOut)
    expect(readOAuthCode({ error: 'user_cancelled_authorize' })).toEqual(backedOut)
  })

  it.each([
    { error: 'access_denied', error_code: 'user_banned' },
    { error: 'server_error', error_description: 'Error getting user email' },
    {},
  ])('reports a real failure in Korean: %o', (params) => {
    expect(readOAuthCode(params).error).toContain('로그인하지 못했습니다')
  })
})

describe('SupabaseAuthRepository social sign-in', () => {
  const session = {
    access_token: 'token',
    refresh_token: 'refresh',
    token_type: 'bearer',
    expires_in: 3600,
    user: { id: 'u-1', email: 'relay@example.com', user_metadata: {} },
  }

  // No test reaches the network: an empty settings reply leaves every provider on.
  const offline = async () => Response.json({})

  beforeEach(() => {
    vi.stubGlobal('fetch', offline)
    configureRuntime({
      supabaseUrl: 'http://localhost:1',
      supabaseAnonKey: 'test',
      oauthRedirectUrl: 'couplecalendar://auth/callback',
    })
  })
  afterEach(async () => {
    vi.stubGlobal('fetch', offline)
    await supabaseBrowser.auth.signOut({ scope: 'local' }).catch(() => undefined)
  })

  it.each(['kakao', 'google', 'apple'] as const)('builds the %s page address', async (provider) => {
    const { data } = await new SupabaseAuthRepository().signInWithProvider(provider)
    const url = new URL(data?.url ?? '')
    expect(url.searchParams.get('provider')).toBe(provider)
    expect(url.searchParams.get('redirect_to')).toBe('couplecalendar://auth/callback')
  })

  it('explains that a provider is switched off instead of opening its error page', async () => {
    vi.stubGlobal('fetch', async () => Response.json({ external: { kakao: false, google: true } }))
    const repository = new SupabaseAuthRepository()
    const off = await repository.signInWithProvider('kakao')
    expect(off.data).toBeNull()
    expect(off.error).toContain('아직 사용할 수 없는 로그인 방식')
    expect((await repository.signInWithProvider('google')).data?.url).toContain('provider=google')
  })

  it('exposes the Apple name as soon as SIGNED_IN fires, even when saving it fails', async () => {
    const bodies: unknown[] = []
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      if (url.includes('/token')) {
        bodies.push(JSON.parse(String(init.body)))
        return Response.json(session)
      }
      return Response.json({ msg: 'down' }, { status: 400 })
    })
    const repository = new SupabaseAuthRepository()
    const namesOnSignIn: Promise<unknown>[] = []
    const { data: listener } = supabaseBrowser.auth.onAuthStateChange((event) => {
      if (event !== 'SIGNED_IN') return
      namesOnSignIn.push(repository.getSession().then((r) => r.data?.user.userMetadata?.full_name))
    })

    const { error } = await repository.signInWithIdToken({
      provider: 'apple',
      token: 'id-token',
      nonce: 'raw-nonce',
      fullName: '김지훈',
    })
    listener.subscription.unsubscribe()

    expect(error).toBeNull()
    expect(bodies[0]).toMatchObject({ provider: 'apple', id_token: 'id-token', nonce: 'raw-nonce' })
    expect(await Promise.all(namesOnSignIn)).toEqual(['김지훈'])
    expect((await repository.getSession()).data?.user.userMetadata?.full_name).toBe('김지훈')

    // Another account signing in during the same run must not inherit that name.
    await repository.signIn('other@example.com', 'secret123')
    expect((await repository.getSession()).data?.user.userMetadata?.full_name).toBeUndefined()
  })

  it('explains a provider that is not switched on yet', async () => {
    vi.stubGlobal('fetch', async () =>
      Response.json({ code: 400, error_code: 'provider_disabled', msg: 'English' }, { status: 400 })
    )
    const { error } = await new SupabaseAuthRepository().signInWithIdToken({
      provider: 'apple',
      token: 't',
      nonce: 'n',
    })
    expect(error).toContain('아직 사용할 수 없는 로그인 방식')
  })
})
