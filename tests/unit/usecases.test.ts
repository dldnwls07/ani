import { describe, it, expect, vi } from 'vitest'
import { WishlistUseCase } from '@/application/wishlist/usecases/WishlistUseCase'
import { AuthUseCase } from '@/application/user/usecases/AuthUseCase'
import { AnniversaryUseCase } from '@/application/couple/usecases/AnniversaryUseCase'
import { CoupleUseCase } from '@/application/couple/usecases/CoupleUseCase'
import { InviteCode } from '@/domain/couple/entities/Couple'
import { IAnniversaryRepository } from '@/domain/couple/repositories/IAnniversaryRepository'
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

  it('rejects weak or whitespace passwords in signUp without calling the repository', async () => {
    const repo = new MockAuthRepository()
    const signUpSpy = vi.spyOn(repo, 'signUp')
    const useCase = new AuthUseCase(repo)

    for (const password of ['123456', 'short1', 'secret 123']) {
      const result = await useCase.signUp('a@example.com', password, 'Alex')
      expect(result.data).toBeNull()
      expect(result.error).toBeTruthy()
    }
    expect(signUpSpy).not.toHaveBeenCalled()
  })
})

describe('CoupleUseCase', () => {
  it('creates an active couple, validates invite code, and matches an existing code', async () => {
    const ALICE = '00000000-0000-0000-0000-000000000003'
    const useCase = new CoupleUseCase(new MockCoupleRepository())

    const created = await useCase.createInvite(ALICE, '2026-01-01')
    expect(created.error).toBeNull()
    expect(created.data?.inviteCode).toMatch(/^[A-Z0-9]{6}$/)
    expect(InviteCode.isValid(created.data!.inviteCode)).toBe(true)

    const matched = await useCase.matchCouple(created.data!.inviteCode, '2026-01-01')
    expect(matched.error).toBeNull()
    expect(matched.data).toBe(created.data!.id)

    for (const date of ['', '2026-02-30', '2999-01-01']) {
      const undated = await useCase.createInvite('00000000-0000-0000-0000-000000000002', date)
      expect(undated.data).toBeNull()
      expect(undated.error).toBeTruthy()
    }

    const invalid = await useCase.matchCouple('bad', '2026-01-01')
    expect(invalid.data).toBeNull()
    expect(invalid.error).toBeTruthy()
  })

  it('lets the creator correct the first day and replace the code', async () => {
    const ALICE = '00000000-0000-0000-0000-000000000003'
    const useCase = new CoupleUseCase(new MockCoupleRepository())
    const first = (await useCase.createInvite(ALICE, '2026-01-01')).data!
    expect((await useCase.matchCouple(first.inviteCode, '2026-01-02')).error).toBeTruthy()

    expect((await useCase.changeConnectionDate(first.id, '2026-01-02')).error).toBeNull()
    expect((await useCase.getInvite(ALICE)).data).toMatchObject({ id: first.id, connectionDate: '2026-01-02' })
    expect((await useCase.matchCouple(first.inviteCode, '2026-01-02')).error).toBeNull()

    const second = (await useCase.createInvite(ALICE, '2026-01-02')).data!
    expect((await useCase.getInvite(ALICE)).data?.id).toBe(second.id)
    expect((await useCase.matchCouple(first.inviteCode, '2026-01-02')).error).toBeTruthy()
  })
})

describe('AnniversaryUseCase', () => {
  const setup = () => {
    const create = vi.fn<IAnniversaryRepository['create']>(async (item) => ({
      data: { ...item, id: 'new' },
      error: null,
    }))
    const useCase = new AnniversaryUseCase({ create, findByCoupleId: vi.fn(), delete: vi.fn() })
    const add = (title: string, date = '2027-02-28') =>
      useCase.addAnniversary({ coupleId: 'c', title, date, isRecurring: true })
    return { create, add }
  }

  it('saves the title without the spaces around it', async () => {
    const { add, create } = setup()
    expect((await add(`  ${'가'.repeat(100)} `)).data?.title).toBe('가'.repeat(100))
    expect(create).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['an empty title', '   ', '2027-02-28'],
    ['a title over 100 characters', '가'.repeat(101), '2027-02-28'],
    ['a day that does not exist', '생일', '2027-02-29'],
  ])('refuses %s', async (_name, title, date) => {
    const { add, create } = setup()
    expect((await add(title, date)).error).toBeTruthy()
    expect(create).not.toHaveBeenCalled()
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
