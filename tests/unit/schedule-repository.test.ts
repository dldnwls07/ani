import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SupabaseScheduleRepository } from '@/infrastructure/supabase/repositories/SupabaseScheduleRepository'

const { insert, row } = vi.hoisted(() => ({
  insert: vi.fn(),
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
        select: () => ({ eq: () => ({ single }) }),
      }),
    },
  }
})

describe('all-day schedules in another time zone', () => {
  beforeEach(() => {
    insert.mockClear()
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
})
