import { describe, it, expect, vi } from 'vitest'
import { SessionBootstrapUseCase } from '@/application/user/usecases/SessionBootstrapUseCase'
import { IAuthRepository } from '@/domain/user/repositories/IAuthRepository'
import { IUserRepository } from '@/domain/user/repositories/IUserRepository'
import { ICoupleRepository } from '@/domain/couple/repositories/ICoupleRepository'
import { doesScheduleOverlapDay } from '@/domain/schedule/utils/scheduleDate'
import { sanitizeExternalUrl } from '@/domain/shared/url'
import { useAuthStore } from '@/hooks/useAuthStore'
import { useCoupleStore } from '@/hooks/useCoupleStore'
import { resolveRouteRedirect } from '@/hooks/useSessionSync'

describe('Auth & Couple stores have no hardcoded fake users', () => {
  it('initializes auth and couple stores as empty/unauthenticated', () => {
    const authState = useAuthStore.getState()
    const coupleState = useCoupleStore.getState()

    expect(authState.user).toBeNull()
    expect(authState.isAuthenticated).toBe(false)
    expect(coupleState.couple).toBeNull()
    expect(coupleState.partner).toBeNull()
  })
})

describe('Route access guard (resolveRouteRedirect)', () => {
  it('blocks unauthenticated users from protected routes and redirects to /login', () => {
    const anon = { isAuthenticated: false, hasCouple: false }
    expect(resolveRouteRedirect('/dashboard', anon)).toBe('/login')
    expect(resolveRouteRedirect('/calendar', anon)).toBe('/login')
    expect(resolveRouteRedirect('/wishlist', anon)).toBe('/login')
    expect(resolveRouteRedirect('/onboarding', anon)).toBe('/login')
    expect(resolveRouteRedirect('/login', anon)).toBeNull()
    expect(resolveRouteRedirect('/auth/callback', anon)).toBeNull()
  })

  it('routes authenticated users without a couple to /onboarding', () => {
    const uncoupled = { isAuthenticated: true, hasCouple: false }
    expect(resolveRouteRedirect('/dashboard', uncoupled)).toBe('/onboarding')
    expect(resolveRouteRedirect('/calendar', uncoupled)).toBe('/onboarding')
    expect(resolveRouteRedirect('/wishlist', uncoupled)).toBe('/onboarding')
    expect(resolveRouteRedirect('/login', uncoupled)).toBe('/onboarding')
    expect(resolveRouteRedirect('/onboarding', uncoupled)).toBeNull()
  })

  it('allows coupled users into app pages and redirects them away from /login and /onboarding', () => {
    const coupled = { isAuthenticated: true, hasCouple: true }
    expect(resolveRouteRedirect('/dashboard', coupled)).toBeNull()
    expect(resolveRouteRedirect('/calendar', coupled)).toBeNull()
    expect(resolveRouteRedirect('/wishlist', coupled)).toBeNull()
    expect(resolveRouteRedirect('/login', coupled)).toBe('/dashboard')
    expect(resolveRouteRedirect('/onboarding', coupled)).toBe('/dashboard')
  })
})

describe('SessionBootstrapUseCase', () => {
  const baseAuthRepo = (): IAuthRepository => ({
    signIn: vi.fn(),
    signUp: vi.fn(),
    signOut: vi.fn(),
    signInWithProvider: vi.fn(),
    signInWithIdToken: vi.fn(),
    exchangeCodeForSession: vi.fn().mockResolvedValue({ data: null, error: null }),
    getSession: vi.fn().mockResolvedValue({ data: null, error: null }),
    onAuthStateChange: vi.fn(() => () => {}),
    setAutoRefresh: vi.fn(),
  })

  const baseUserRepo = (): IUserRepository => ({
    findById: vi.fn().mockResolvedValue({ data: null, error: null }),
    ensureProfile: vi.fn(),
    updateStatus: vi.fn().mockResolvedValue({ data: null, error: null }),
  })

  const baseCoupleRepo = (): ICoupleRepository => ({
    findById: vi.fn(),
    findByInviteCode: vi.fn(),
    create: vi.fn(),
    matchPartner: vi.fn(),
    updateTheme: vi.fn(),
  })

  it('returns unauthenticated when no session exists', async () => {
    const useCase = new SessionBootstrapUseCase(baseAuthRepo(), baseUserRepo(), baseCoupleRepo())
    const result = await useCase.hydrateSession()
    expect(result.error).toBeNull()
    expect(result.data?.status).toBe('unauthenticated')
    expect(result.data?.user).toBeNull()
  })

  it('returns profile read error without calling ensureProfile when findById fails', async () => {
    const authRepo = baseAuthRepo()
    vi.mocked(authRepo.getSession).mockResolvedValue({
      data: { accessToken: 'tok', user: { id: 'u-1', email: 'alice@example.com' } },
      error: null,
    })

    const userRepo = baseUserRepo()
    vi.mocked(userRepo.findById).mockResolvedValue({ data: null, error: 'DB unavailable' })

    const useCase = new SessionBootstrapUseCase(authRepo, userRepo, baseCoupleRepo())
    const result = await useCase.hydrateSession()

    expect(result.data).toBeNull()
    expect(result.error).toBe('DB unavailable')
    expect(userRepo.ensureProfile).not.toHaveBeenCalled()
  })

  it('automatically creates a missing profile on first verified login', async () => {
    const authRepo = baseAuthRepo()
    vi.mocked(authRepo.getSession).mockResolvedValue({
      data: {
        accessToken: 'tok',
        user: {
          id: 'u-1',
          email: 'alice@example.com',
          userMetadata: { nickname: 'Alice' },
        },
      },
      error: null,
    })

    const userRepo = baseUserRepo()
    vi.mocked(userRepo.findById).mockResolvedValue({ data: null, error: null })
    vi.mocked(userRepo.ensureProfile).mockResolvedValue({
      data: {
        id: 'u-1',
        email: 'alice@example.com',
        nickname: 'Alice',
        statusMessage: '온라인',
        statusUpdatedAt: '2026-12-27T00:00:00.000Z',
        createdAt: '2026-12-27T00:00:00.000Z',
      },
      error: null,
    })

    const useCase = new SessionBootstrapUseCase(authRepo, userRepo, baseCoupleRepo())
    const result = await useCase.hydrateSession()

    expect(userRepo.ensureProfile).toHaveBeenCalledWith({
      id: 'u-1',
      email: 'alice@example.com',
      nickname: 'Alice',
    })
    expect(result.error).toBeNull()
    expect(result.data?.status).toBe('authenticated')
    expect(result.data?.user?.nickname).toBe('Alice')
    expect(result.data?.couple).toBeNull()
  })

  it('hydrates couple and partner when user belongs to a couple', async () => {
    const authRepo = baseAuthRepo()
    vi.mocked(authRepo.getSession).mockResolvedValue({
      data: { accessToken: 'tok', user: { id: 'u-1', email: 'alice@example.com' } },
      error: null,
    })

    const userRepo = baseUserRepo()
    vi.mocked(userRepo.findById)
      .mockResolvedValueOnce({
        data: {
          id: 'u-1',
          email: 'alice@example.com',
          nickname: 'Alice',
          coupleId: 'c-1',
          statusMessage: '온라인',
          statusUpdatedAt: '2026-12-27T00:00:00.000Z',
          createdAt: '2026-12-27T00:00:00.000Z',
        },
        error: null,
      })
      .mockResolvedValueOnce({
        data: {
          id: 'u-2',
          email: '',
          nickname: 'Bob',
          coupleId: 'c-1',
          statusMessage: '업무 중',
          statusUpdatedAt: '2026-12-27T00:00:00.000Z',
          createdAt: '2026-12-27T00:00:00.000Z',
        },
        error: null,
      })

    const coupleRepo = baseCoupleRepo()
    vi.mocked(coupleRepo.findById).mockResolvedValue({
      data: {
        id: 'c-1',
        inviteCode: 'ABC123',
        partner1Id: 'u-1',
        partner2Id: 'u-2',
        connectionDate: '2026-01-01',
        themePreference: { primary: '#FF6B6B', secondary: '#4ECDC4' },
        isActive: true,
        createdAt: '2026-01-01T00:00:00.000Z',
      },
      error: null,
    })

    const useCase = new SessionBootstrapUseCase(authRepo, userRepo, coupleRepo)
    const result = await useCase.hydrateSession()

    expect(result.error).toBeNull()
    expect(result.data?.couple?.id).toBe('c-1')
    expect(result.data?.partner?.nickname).toBe('Bob')
  })

  it('propagates status update failure cleanly', async () => {
    const userRepo = baseUserRepo()
    vi.mocked(userRepo.updateStatus).mockResolvedValue({ data: null, error: 'RLS denied' })
    const useCase = new SessionBootstrapUseCase(baseAuthRepo(), userRepo, baseCoupleRepo())

    const res = await useCase.updateStatus('u-1', '식사 중')
    expect(res.error).toBe('RLS denied')
  })
})

describe('doesScheduleOverlapDay (multi-day calendar support)', () => {
  it('matches start day, middle days, and end day of a multi-day schedule', () => {
    const schedule = {
      startDatetime: new Date(2026, 11, 24, 14, 0, 0).toISOString(),
      endDatetime: new Date(2026, 11, 26, 11, 0, 0).toISOString(),
    }

    expect(doesScheduleOverlapDay(schedule, new Date(2026, 11, 23))).toBe(false)
    expect(doesScheduleOverlapDay(schedule, new Date(2026, 11, 24))).toBe(true)
    expect(doesScheduleOverlapDay(schedule, new Date(2026, 11, 25))).toBe(true)
    expect(doesScheduleOverlapDay(schedule, new Date(2026, 11, 26))).toBe(true)
    expect(doesScheduleOverlapDay(schedule, new Date(2026, 11, 27))).toBe(false)
  })
})

describe('sanitizeExternalUrl', () => {
  it('permits http and https URLs and blocks javascript/data/invalid URLs', () => {
    expect(sanitizeExternalUrl('https://map.naver.com/p/entry/123')).toBe(
      'https://map.naver.com/p/entry/123'
    )
    expect(sanitizeExternalUrl('http://example.com')).toBe('http://example.com/')
    expect(sanitizeExternalUrl('javascript:alert(1)')).toBeNull()
    expect(sanitizeExternalUrl('JAVASCRIPT:alert(1)')).toBeNull()
    expect(sanitizeExternalUrl('data:text/html,<script>alert(1)</script>')).toBeNull()
    expect(sanitizeExternalUrl('not-a-url')).toBeNull()
    expect(sanitizeExternalUrl('')).toBeNull()
  })
})
