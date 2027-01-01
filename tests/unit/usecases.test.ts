import { describe, it, expect, vi } from 'vitest'
import { WishlistUseCase } from '@/application/wishlist/usecases/WishlistUseCase'
import { AuthUseCase } from '@/application/user/usecases/AuthUseCase'
import { CoupleUseCase } from '@/application/couple/usecases/CoupleUseCase'
import { InviteCode } from '@/domain/couple/entities/Couple'
import { IWishlistRepository } from '@/domain/wishlist/repositories/IWishlistRepository'
import { MockAuthRepository } from '@/infrastructure/mock/repositories/MockAuthRepository'
import { MockCoupleRepository } from '@/infrastructure/mock/repositories/MockCoupleRepository'
import { MockWishlistRepository } from '@/infrastructure/mock/repositories/MockWishlistRepository'
import { supabaseBrowser } from '@/infrastructure/supabase/client'

describe('WishlistUseCase', () => {
  it('creates, fetches, toggles agreement, and deletes wish items via repository DI', async () => {
    const repo = new MockWishlistRepository()
    const useCase = new WishlistUseCase(repo)
    const coupleId = '00000000-0000-0000-0000-0000000000aa'
    const userId = '00000000-0000-0000-0000-000000000001'

    const created = await useCase.createWish({
      coupleId,
      creatorId: userId,
      title: 'Seongsu Soba',
      pioneerUrl: 'https://example.com/soba',
      category: 'RESTAURANT',
    })
    expect(created.error).toBeNull()
    expect(created.data?.title).toBe('Seongsu Soba')

    const list = await useCase.getWishlist(coupleId)
    expect(list.error).toBeNull()
    expect(list.data).toHaveLength(1)

    const agreed = await useCase.toggleAgree(created.data!.id, userId, [])
    expect(agreed.error).toBeNull()
    expect(agreed.data).toEqual([userId])

    const unagreed = await useCase.toggleAgree(created.data!.id, userId, [userId])
    expect(unagreed.error).toBeNull()
    expect(unagreed.data).toEqual([])

    // The partner agreed after this screen loaded: a stale list must not erase that.
    await useCase.toggleAgree(created.data!.id, 'partner', [])
    const both = await useCase.toggleAgree(created.data!.id, userId, [])
    expect(both.data).toEqual(['partner', userId])

    const deleted = await useCase.deleteWish(created.data!.id)
    expect(deleted.error).toBeNull()

    const afterDelete = await useCase.getWishlist(coupleId)
    expect(afterDelete.data).toHaveLength(0)
  })

  it('propagates repository error when toggleAgree fails', async () => {
    const failingRepo: IWishlistRepository = {
      findByCoupleId: vi.fn(),
      create: vi.fn(),
      setAgreement: vi.fn().mockResolvedValue({ data: null, error: 'DB update failed' }),
      delete: vi.fn(),
    }
    const useCase = new WishlistUseCase(failingRepo)
    const result = await useCase.toggleAgree('w1', 'u1', [])
    expect(result.data).toBeNull()
    expect(result.error).toBe('DB update failed')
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
  it('allows module import without env vars and throws only on actual client access', () => {
    const originalUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const originalKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    delete process.env.NEXT_PUBLIC_SUPABASE_URL
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

    try {
      expect(supabaseBrowser).toBeDefined()
      expect((supabaseBrowser as unknown as { then?: unknown }).then).toBeUndefined()
      expect(() => supabaseBrowser.auth).toThrow(/Supabase 환경 변수가 없습니다/)
    } finally {
      if (originalUrl !== undefined) process.env.NEXT_PUBLIC_SUPABASE_URL = originalUrl
      if (originalKey !== undefined) process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = originalKey
    }
  })
})
