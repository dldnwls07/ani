import { beforeEach, describe, expect, it, vi } from 'vitest'
import { HolidayUseCase } from '@/application/schedule/usecases/HolidayUseCase'
import { getHolidayName, parseHolidayYears } from '@/domain/shared/holidays'
import type { IApiClient } from '@/domain/shared/ports/IApiClient'

const DAY_MS = 24 * 60 * 60 * 1000

describe('published holidays', () => {
  let storage: Map<string, string>
  let calls: number
  let answer: { data: object; error: null } | { data: null; error: string }
  const create = () =>
    new HolidayUseCase(
      {
        post: async () => {
          calls += 1
          return answer
        },
      } as IApiClient,
      () => ({
        getItem: async (key) => storage.get(key) ?? null,
        setItem: async (key, value) => void storage.set(key, value),
      })
    )

  beforeEach(() => {
    storage = new Map()
    calls = 0
    answer = { data: { data: { years: { 2029: { '2029-01-01': '신정' } }, isComplete: true } }, error: null }
  })

  it('asks once a day and keeps the answer on the phone', async () => {
    expect(await create().getSaved()).toEqual({})
    const now = Date.now()
    expect((await create().refresh(now)).data).toEqual({ 2029: { '2029-01-01': '신정' } })
    await create().refresh(now + DAY_MS - 1)
    expect(calls).toBe(1)
    expect(await create().getSaved()).toEqual({ 2029: { '2029-01-01': '신정' } })

    answer = { data: { data: { years: { 2030: { '2030-01-01': '신정' } }, isComplete: true } }, error: null }
    expect(Object.keys((await create().refresh(now + DAY_MS)).data ?? {})).toEqual(['2029', '2030'])
    // The clock of the phone was set back.
    await create().refresh(now - DAY_MS)
    expect(calls).toBe(3)
  })

  it('tries again after a failure and survives a broken file', async () => {
    answer = { data: null, error: '서버 오류' }
    expect((await create().refresh()).error).toBe('서버 오류')
    await create().refresh()
    expect(calls).toBe(2)
    storage.set('holidays:v1', '{broken')
    expect(await create().getSaved()).toEqual({})
  })

  it('asks again the same day when a year was missing', async () => {
    answer = { data: { data: { years: { 2029: { '2029-01-01': '신정' } }, isComplete: false } }, error: null }
    await create().refresh()
    await create().refresh()
    expect(calls).toBe(2)
    expect(await create().getSaved()).toEqual({ 2029: { '2029-01-01': '신정' } })
  })

  it('shows them even when the phone cannot keep them', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    storage.set = () => {
      throw new Error('full')
    }
    expect((await create().refresh()).data).toEqual({ 2029: { '2029-01-01': '신정' } })
    expect(log).toHaveBeenCalled()
    log.mockRestore()
  })

  it('replaces a whole year, so that a cancelled day goes away', () => {
    const published = { 2027: { '2027-01-01': '1월1일', '2027-03-12': '임시공휴일' } }
    expect(getHolidayName(new Date(2027, 2, 12), published)).toBe('임시공휴일')
    expect(getHolidayName(new Date(2027, 0, 1), published)).toBe('1월1일')
    expect(getHolidayName(new Date(2027, 11, 25), published)).toBeUndefined()
    expect(getHolidayName(new Date(2028, 11, 25), published)).toBe('성탄절')
  })

  it('takes only days that belong to their year', () => {
    expect(
      parseHolidayYears({
        2027: { '2027-01-01': '신정', '2028-01-01': '신정', '2027-13-01': '없는 날', '2027-01-02': 3 },
        2028: {},
        next: { '2027-01-01': '신정' },
        2029: ['2029-01-01'],
      })
    ).toEqual({ 2027: { '2027-01-01': '신정' } })
    expect(parseHolidayYears('<html>')).toEqual({})
  })
})
