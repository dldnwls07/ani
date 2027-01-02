import { ScheduleUpdate } from '@/domain/schedule/entities/Schedule'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createClient } from '@supabase/supabase-js'
import { SupabaseScheduleRepository } from '@/infrastructure/supabase/repositories/SupabaseScheduleRepository'

const { insert, update, row } = vi.hoisted(() => ({
  insert: vi.fn(),
  update: vi.fn(),
  row: {} as Record<string, unknown>,
}))

vi.mock('@/infrastructure/supabase/client', () => {
  const single = async () => ({ data: row, error: null })
  return {
    supabaseBrowser: {
      from: () => ({
        insert: (values: unknown) => {
          insert(values)
          return { select: () => ({ single }) }
        },
        update: (values: unknown) => {
          update(values)
          return { eq: () => ({ select: () => ({ single }) }) }
        },
        select: () => ({ eq: () => ({ single }) }),
      }),
    },
  }
})

describe('all-day schedules in another time zone', () => {
  beforeEach(() => {
    insert.mockClear()
    update.mockClear()
    for (const key of Object.keys(row)) delete row[key]
  })

  it('saves calendar days and shows the same days elsewhere', async () => {
    const repository = new SupabaseScheduleRepository()
    vi.stubEnv('TZ', 'Asia/Seoul')
    const start = new Date(2027, 0, 5).toISOString()
    const end = new Date(2027, 0, 7).toISOString()
    await repository.create({
      coupleId: 'c',
      creatorId: 'a',
      title: 'trip',
      startDatetime: start,
      endDatetime: end,
      isAllDay: true,
      scheduleType: 'SHARED',
    })
    const saved = insert.mock.calls[0][0]
    expect(saved).toMatchObject({ start_date: '2027-01-05', end_date: '2027-01-07' })

    vi.stubEnv('TZ', 'America/Los_Angeles')
    Object.assign(row, saved)
    const { data } = await repository.findById('trip')
    expect(data && new Date(data.startDatetime)).toEqual(new Date(2027, 0, 5))
    expect(data && new Date(data.endDatetime)).toEqual(new Date(2027, 0, 7))
  })

  it('reads all-day rows saved before the dates existed', async () => {
    Object.assign(row, {
      is_all_day: true,
      start_date: null,
      end_date: null,
      start_datetime: '2026-12-28T15:00:00+00:00',
      end_datetime: '2026-12-29T14:59:59.999+00:00',
    })
    const { data } = await new SupabaseScheduleRepository().findById('old')
    expect(data?.startDatetime).toBe('2026-12-28T15:00:00+00:00')
  })

  const day = (date: number) => new Date(2027, 0, date).toISOString()

  it('moves the stored days together with the instants', async () => {
    await new SupabaseScheduleRepository().update('trip', {
      startDatetime: day(8),
      endDatetime: day(9),
      isAllDay: true,
    })
    expect(update.mock.calls[0][0]).toMatchObject({
      start_datetime: day(8),
      start_date: '2027-01-08',
      end_date: '2027-01-09',
    })
  })

  it.each([
    ['only the times', { startDatetime: day(8), endDatetime: day(9) }],
    ['only the flag', { isAllDay: true }],
    ['a date that is not one', { startDatetime: 'x', endDatetime: day(9), isAllDay: true }],
  ])('refuses to change %s', async (_, changes) => {
    const result = await new SupabaseScheduleRepository().update('trip', changes as ScheduleUpdate)
    expect(result.error).toContain('날짜와 시간')
    expect(update).not.toHaveBeenCalled()
  })
})

it('searches for signs as they are, not as a pattern or a filter', async () => {
  const request = vi.fn(async (_url: unknown) => Response.json([]))
  const client = createClient('https://db.test', 'key', { global: { fetch: request } })
  await new SupabaseScheduleRepository(client).search('couple', '50% (a_b)*,"c\\')

  const { searchParams } = new URL(String(request.mock.calls[0][0]))
  const pattern = String.raw`"50% \\(a_b\\)\\*,\"c\\\\"`
  expect(searchParams.get('or')).toBe(
    `(title.imatch.${pattern},description.imatch.${pattern},location_data->>name.imatch.${pattern})`
  )
  expect(searchParams.get('couple_id')).toBe('eq.couple')
  expect(searchParams.get('is_cancelled')).toBe('eq.false')
})
