import { describe, it, expect, vi } from 'vitest'
import { WishlistUseCase } from '@/application/wishlist/usecases/WishlistUseCase'
import { AuthUseCase } from '@/application/user/usecases/AuthUseCase'
import { CoupleUseCase } from '@/application/couple/usecases/CoupleUseCase'
import { InviteCode } from '@/domain/couple/entities/Couple'
import { WishItem } from '@/domain/wishlist/entities/WishItem'
import { IWishlistRepository } from '@/domain/wishlist/repositories/IWishlistRepository'
import { MockAuthRepository } from '@/infrastructure/mock/repositories/MockAuthRepository'
import { MockCoupleRepository } from '@/infrastructure/mock/repositories/MockCoupleRepository'
import { MockWishlistRepository } from '@/infrastructure/mock/repositories/MockWishlistRepository'
import { configureRuntime } from '@/infrastructure/config/runtime'
import { supabaseBrowser } from '@/infrastructure/supabase/client'

describe('WishlistUseCase', () => {
  it('creates, fetches, and toggles agreement of wish items via repository DI', async () => {
    const repo = new MockWishlistRepository()
    const useCase = new WishlistUseCase(repo)
    const coupleId = '00000000-0000-0000-0000-0000000000aa'
    const userId = '00000000-0000-0000-0000-000000000001'

    const created = await useCase.createWish({
      coupleId,
      creatorId: userId,
      title: 'Seongsu Soba',
      linkUrl: 'https://example.com/soba',
      category: 'RESTAURANT',
    })
    expect(created.error).toBeNull()
    expect(created.data?.title).toBe('Seongsu Soba')

    const list = await useCase.getWishlist(coupleId)
    expect(list.error).toBeNull()
    expect(list.data).toHaveLength(1)

    const wish = created.data!
    expect((await useCase.toggleAgree(wish, userId)).data).toEqual([userId])
    expect((await useCase.toggleAgree({ ...wish, agreedBy: [userId] }, userId)).data).toEqual([])

    // The partner agreed after this screen loaded: a stale list must not erase that.
    await useCase.toggleAgree(wish, 'partner')
    expect((await useCase.toggleAgree(wish, userId)).data).toEqual(['partner', userId])
  })

  it('propagates repository error when toggleAgree fails', async () => {
    const failingRepo: IWishlistRepository = {
      findByCoupleId: vi.fn(),
      create: vi.fn(),
      setAgreement: vi.fn().mockResolvedValue({ data: null, error: 'DB update failed' }),
    }
    const wish: WishItem = {
      id: 'w1',
      coupleId: 'c1',
      creatorId: 'u1',
      title: 'Soba',
      category: 'RESTAURANT',
      agreedBy: [],
      createdAt: '2027-01-01T00:00:00.000Z',
    }
    const result = await new WishlistUseCase(failingRepo).toggleAgree(wish, 'u1')
    expect(result).toEqual({ data: null, error: 'DB update failed' })
  })
})

describe('AuthUseCase', () => {
  it('supports email signUp, signIn (success & failure), signInWithProvider, getSession, and signOut', async () => {
    const useCase = new AuthUseCase(new MockAuthRepository())

    const signUp = await useCase.signUp('a@example.com', 'secret123', 'Alex')
    expect(signUp.error).toBeNull()
    expect(signUp.data?.nickname).toBe('Alex')

    const failedSignIn = await useCase.signIn('a@example.com', 'error')
    expect(failedSignIn.data).toBeNull()
    expect(failedSignIn.error).toBeTruthy()

    const signIn = await useCase.signIn('a@example.com', 'secret123')
    expect(signIn.error).toBeNull()
    expect(signIn.data?.email).toBe('a@example.com')

    const session = await useCase.getSession()
    expect(session.error).toBeNull()
    expect(session.data?.user.email).toBe('a@example.com')

    const oauth = await useCase.signInWithProvider('kakao')
    expect(oauth.error).toBeNull()
    expect(oauth.data?.url).toBe('/auth/callback')

    const signOut = await useCase.signOut()
    expect(signOut.error).toBeNull()

    const afterSignOut = await useCase.getSession()
    expect(afterSignOut.data).toBeNull()
  })

  it('finishes a web redirect once, also when the client has used the code already', async () => {
    const repository = new MockAuthRepository()
    const useCase = new AuthUseCase(repository)
    const exchange = vi.spyOn(repository, 'exchangeCodeForSession')
    const session = { accessToken: 'tok', user: { id: 'u-1' } }
    const getSession = vi.spyOn(repository, 'getSession')

    getSession.mockResolvedValueOnce({ data: session, error: null })
    expect((await useCase.completeRedirect('code')).error).toBeNull()
    expect(exchange).not.toHaveBeenCalled()

    exchange.mockResolvedValue({ data: null, error: 'code used' })
    getSession
      .mockResolvedValueOnce({ data: null, error: null })
      .mockResolvedValueOnce({ data: session, error: null })
    expect((await useCase.completeRedirect('code')).error).toBeNull()

    getSession.mockResolvedValue({ data: null, error: null })
    expect((await useCase.completeRedirect('code')).error).toBe('code used')
  })
})

describe('CoupleUseCase', () => {
  it('creates an active couple, validates invite code, and matches an existing code', async () => {
    const useCase = new CoupleUseCase(new MockCoupleRepository())

    const created = await useCase.createCouple('00000000-0000-0000-0000-000000000001', '2026-01-01')
    expect(created.error).toBeNull()
    expect(created.data?.inviteCode).toMatch(/^[A-Z0-9]{6}$/)
    expect(InviteCode.isValid(created.data!.inviteCode)).toBe(true)

    const matched = await useCase.matchCouple(created.data!.inviteCode)
    expect(matched.error).toBeNull()
    expect(matched.data).toBe(created.data!.coupleId)

    const invalid = await useCase.matchCouple('bad')
    expect(invalid.data).toBeNull()
    expect(invalid.error).toBeTruthy()
  })
})

describe('supabaseBrowser lazy initialization', () => {
  it('allows module import without configuration and throws only on actual client access', () => {
    configureRuntime({ supabaseUrl: undefined, supabaseAnonKey: undefined })
    expect(supabaseBrowser).toBeDefined()
    expect((supabaseBrowser as unknown as { then?: unknown }).then).toBeUndefined()
    expect(() => supabaseBrowser.auth).toThrow(/Supabase 환경 변수가 없습니다/)
  })
})
