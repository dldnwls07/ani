import { describe, expect, it, vi } from 'vitest'
import { ScheduleCacheUseCase } from '@/application/schedule/usecases/ScheduleCacheUseCase'
import type { Schedule } from '@/domain/schedule/entities/Schedule'
import type { IDeviceStorage } from '@/domain/shared/ports/IDeviceStorage'

const scope = { coupleId: 'couple-1', userId: 'user-1' }
const makeSchedule = (id: string): Schedule => ({
  id,
  coupleId: scope.coupleId,
  creatorId: scope.userId,
  title: id,
  startDatetime: '2027-01-05T09:00:00.000Z',
  endDatetime: '2027-01-05T10:00:00.000Z',
  isAllDay: false,
  scheduleType: 'SHARED',
  createdAt: '2027-01-01T00:00:00.000Z',
})

function createMemoryStorage() {
  const store = new Map<string, string>()
  const storage: IDeviceStorage = {
    getItem: vi.fn(async (key: string) => store.get(key) ?? null),
    setItem: vi.fn(async (key: string, value: string) => {
      store.set(key, value)
    }),
  }
  return { store, storage }
}

describe('ScheduleCacheUseCase', () => {
  it('stores up to 12 ranges in memory and persists the 6 most recent per scope', async () => {
    const { store, storage } = createMemoryStorage()
    const cache = new ScheduleCacheUseCase(() => storage)

    for (let i = 1; i <= 13; i += 1) {
      cache.save(scope, `r${i}`, [makeSchedule(`s${i}`)], i)
    }

    expect(cache.getMemory(scope, 'r1')).toBeNull()
    expect(cache.getMemory(scope, 'r2')).toMatchObject({ revision: 2 })
    expect(cache.getMemory(scope, 'r13')).toMatchObject({
      revision: 13,
      schedules: [expect.objectContaining({ id: 's13' })],
    })

    const persisted = JSON.parse(store.get('schedule-cache:v1:couple-1:user-1') ?? '[]') as {
      rangeKey: string
    }[]
    expect(persisted.map(({ rangeKey }) => rangeKey)).toEqual([
      'r8',
      'r9',
      'r10',
      'r11',
      'r12',
      'r13',
    ])

    const freshCache = new ScheduleCacheUseCase(() => storage)
    expect(await freshCache.loadPersisted(scope, 'r13')).toEqual([
      expect.objectContaining({ id: 's13' }),
    ])
    expect(await freshCache.loadPersisted(scope, 'r1')).toBeNull()
  })

  it('ignores corrupt JSON and storage failures safely', async () => {
    const { store, storage } = createMemoryStorage()
    store.set('schedule-cache:v1:couple-1:user-1', '{not-json')
    const cache = new ScheduleCacheUseCase(() => storage)
    expect(await cache.loadPersisted(scope, 'r1')).toBeNull()

    store.set(
      'schedule-cache:v1:couple-1:user-1',
      JSON.stringify([{ rangeKey: 'r1', schedules: [{ bad: true }] }])
    )
    expect(await cache.loadPersisted(scope, 'r1')).toBeNull()

    const failing: IDeviceStorage = {
      getItem: vi.fn().mockRejectedValue(new Error('disk error')),
      setItem: vi.fn().mockRejectedValue(new Error('disk full')),
    }
    const safeCache = new ScheduleCacheUseCase(() => failing)
    expect(() => safeCache.save(scope, 'r1', [makeSchedule('s1')], 1)).not.toThrow()
    expect(await safeCache.loadPersisted(scope, 'r1')).toBeNull()
    await expect(safeCache.clear(scope)).resolves.toBeUndefined()
  })

  it('wipes memory and persisted entries for a scope on clear', async () => {
    const { store, storage } = createMemoryStorage()
    const other = { coupleId: 'couple-2', userId: 'user-2' }
    const cache = new ScheduleCacheUseCase(() => storage)

    cache.save(scope, 'r1', [makeSchedule('secret')], 1)
    cache.save(other, 'r1', [makeSchedule('other')], 1)
    await cache.clear(scope)

    expect(cache.getMemory(scope, 'r1')).toBeNull()
    expect(store.get('schedule-cache:v1:couple-1:user-1')).toBe('')
    expect(cache.getMemory(other, 'r1')).toMatchObject({
      schedules: [expect.objectContaining({ id: 'other' })],
    })

    await cache.clear()
    expect(cache.getMemory(other, 'r1')).toBeNull()
  })
})
