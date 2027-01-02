import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DAILY_COURSE_LIMIT, SWAPS_PER_RECOMMENDATION } from '@/domain/course/entities/CourseAnswers'
import { getQuotaDay } from '@/domain/course/utils/quotaDay'
import { databaseCourseQuota } from '@/infrastructure/api/courseQuota'

function mockSupabase(handler: (url: URL, init?: RequestInit) => Response) {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://db.example.com')
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon-key')
  vi.stubGlobal('fetch', async (input: unknown, init?: RequestInit) =>
    handler(new URL(String(input)), init)
  )
}

describe('getQuotaDay', () => {
  it('computes calendar days in Asia/Seoul across midnight and year boundaries', () => {
    expect(getQuotaDay(0, new Date('2026-12-31T14:59:59.999Z'))).toBe('2026-12-31')
    const newYearKst = new Date('2026-12-31T15:00:00.000Z') // 2027-01-01 00:00 KST
    expect(getQuotaDay(0, newYearKst)).toBe('2027-01-01')
    expect(getQuotaDay(-1, newYearKst)).toBe('2026-12-31')
  })
})

describe('databaseCourseQuota', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-02T15:30:00Z') }) // 2027-01-03 KST
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('returns full daily limit when no course_usage row exists for today', async () => {
    const seenUrls: string[] = []
    let authHeader: string | null = null
    mockSupabase((url, init) => {
      seenUrls.push(url.toString())
      authHeader = new Headers(init?.headers).get('authorization')
      return Response.json([])
    })

    await expect(databaseCourseQuota.getRecommendationLeft('tok')).resolves.toBe(DAILY_COURSE_LIMIT)
    expect(seenUrls.at(-1)).toContain('used_on=eq.2027-01-03')
    expect(authHeader).toBe('Bearer tok')
  })

  it('returns remaining recommendations from today usage row and clamps at zero', async () => {
    mockSupabase(() => Response.json([{ used_count: 1 }]))
    await expect(databaseCourseQuota.getRecommendationLeft('tok')).resolves.toBe(2)

    mockSupabase(() => Response.json([{ used_count: DAILY_COURSE_LIMIT + 2 }]))
    await expect(databaseCourseQuota.getRecommendationLeft('tok')).resolves.toBe(0)
  })

  it('rejects when recommendation pre-check fails or returns an invalid shape', async () => {
    mockSupabase(() => Response.json({ message: 'permission denied' }, { status: 500 }))
    await expect(databaseCourseQuota.getRecommendationLeft('tok')).rejects.toThrow()

    mockSupabase(() => Response.json([{ used_count: 'bad' }]))
    await expect(databaseCourseQuota.getRecommendationLeft('tok')).rejects.toThrow(
      /Unexpected quota response/
    )

    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '')
    await expect(databaseCourseQuota.getRecommendationLeft('tok')).rejects.toThrow(/not configured/)
  })

  it('reads remaining swaps for today and yesterday and refuses older or unmade recommendations', async () => {
    const fetchSpy = vi.fn(() => Response.json([{ used_count: 2, swap_counts: [1, 3, 0] }]))
    mockSupabase(() => fetchSpy())

    await expect(
      databaseCourseQuota.getSwapLeft('tok', { day: '2027-01-03', number: 1 })
    ).resolves.toBe(SWAPS_PER_RECOMMENDATION - 1)
    await expect(
      databaseCourseQuota.getSwapLeft('tok', { day: '2027-01-02', number: 2 })
    ).resolves.toBe(0)
    await expect(
      databaseCourseQuota.getSwapLeft('tok', { day: '2027-01-03', number: 3 })
    ).resolves.toBe(0)

    fetchSpy.mockClear()
    await expect(
      databaseCourseQuota.getSwapLeft('tok', { day: '2027-01-01', number: 1 })
    ).resolves.toBe(0)
    await expect(
      databaseCourseQuota.getSwapLeft('tok', { day: '2027-01-03', number: 1.5 })
    ).resolves.toBe(0)
    expect(fetchSpy).not.toHaveBeenCalled()

    mockSupabase(() => Response.json([{ used_count: 1, swap_counts: [SWAPS_PER_RECOMMENDATION + 1] }]))
    await expect(
      databaseCourseQuota.getSwapLeft('tok', { day: '2027-01-03', number: 1 })
    ).resolves.toBe(0)

    mockSupabase(() => Response.json([{ used_count: 1, swap_counts: 'bad' }]))
    await expect(
      databaseCourseQuota.getSwapLeft('tok', { day: '2027-01-03', number: 1 })
    ).rejects.toThrow(/Unexpected quota response/)

    mockSupabase(() => Response.json([]))
    await expect(
      databaseCourseQuota.getSwapLeft('tok', { day: '2027-01-03', number: 1 })
    ).resolves.toBe(0)
  })

  it('consumes recommendation and swap quotas via RPC and rejects invalid shapes or DB errors', async () => {
    mockSupabase((url) => {
      if (url.pathname.endsWith('/consume_course_quota')) {
        return Response.json({ day: '2027-01-03', left: 2 })
      }
      if (url.pathname.endsWith('/consume_course_swap')) {
        return Response.json(1)
      }
      return Response.json({ message: 'unexpected' }, { status: 404 })
    })

    await expect(databaseCourseQuota.takeRecommendation('tok')).resolves.toEqual({
      day: '2027-01-03',
      left: 2,
    })
    await expect(
      databaseCourseQuota.takeSwap('tok', { day: '2027-01-03', number: 1 })
    ).resolves.toBe(1)

    mockSupabase(() => Response.json({ day: 123, left: 2 }))
    await expect(databaseCourseQuota.takeRecommendation('tok')).rejects.toThrow(
      /Unexpected quota response/
    )

    mockSupabase(() => Response.json('bad'))
    await expect(
      databaseCourseQuota.takeSwap('tok', { day: '2027-01-03', number: 1 })
    ).rejects.toThrow(/Unexpected quota response/)

    mockSupabase(() => Response.json({ message: 'db down' }, { status: 500 }))
    await expect(
      databaseCourseQuota.takeSwap('tok', { day: '2027-01-03', number: 1 })
    ).rejects.toThrow()
  })
})
