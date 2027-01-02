import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  CALENDAR_ACCESS_DENIED,
  DeviceCalendarUseCase,
} from '@/application/schedule/usecases/DeviceCalendarUseCase'
import type { NewSchedule } from '@/domain/schedule/entities/Schedule'
import type { DeviceEvent, IDeviceCalendar, StoredExport } from '@/domain/schedule/ports/IDeviceCalendar'
import { toCopiedEvents, toExclusiveDayEnd } from '@/domain/schedule/utils/deviceCalendar'
import { MockExternalEventRepository } from '@/infrastructure/mock/repositories/MockExternalEventRepository'
import { MockScheduleRepository } from '@/infrastructure/mock/repositories/MockScheduleRepository'

const NOW = new Date(2027, 0, 5, 12)
const at = (day: number, hour = 0) => new Date(2027, 0, day, hour).toISOString()
const event = (title: string, day = 6, extra: Partial<DeviceEvent> = {}): DeviceEvent => ({
  title,
  startDatetime: at(day, 9),
  endDatetime: at(day, 10),
  isAllDay: false,
  ...extra,
})
const schedule = (extra: Partial<NewSchedule> = {}): NewSchedule => ({
  coupleId: 'couple',
  creatorId: 'me',
  title: '저녁',
  startDatetime: at(6, 18),
  endDatetime: at(6, 20),
  isAllDay: false,
  scheduleType: 'SHARED',
  ...extra,
})

/** A phone with one calendar of the person's own, which must never change. */
class FakePhone implements IDeviceCalendar {
  granted = true
  own: DeviceEvent[] = [event('치과', 6, { calendarId: 'own', color: '#34C759' })]
  exported: StoredExport[] | null = null
  writes = 0
  private nextId = 0

  hasAccess = async () => this.granted
  requestAccess = async () => this.granted
  listCalendars = async () => [
    { id: 'own', title: '개인', color: '#34C759' as const },
    ...(this.exported ? [{ id: 'export', title: '우리사이' }] : []),
  ]
  readEvents = async (ids: readonly string[]) => (ids.includes('own') ? this.own : [])
  openExport = async () => {
    this.exported ??= []
    return 'export'
  }
  readExport = async () => this.exported
  changeExport: IDeviceCalendar['changeExport'] = async (_, { add, removeIds }) => {
    this.writes += add.length + removeIds.length
    this.exported = [
      ...(this.exported ?? []).filter(({ eventId }) => !removeIds.includes(eventId)),
      ...add.map((one) => ({ ...one, eventId: String(this.nextId++) })),
    ]
  }
  closeExport = async () => {
    this.exported = null
  }
}

describe('copying between the phone and the couple', () => {
  let phone: FakePhone
  let schedules: MockScheduleRepository
  let external: MockExternalEventRepository
  let useCase: DeviceCalendarUseCase
  let stored: Map<string, string>

  beforeEach(() => {
    phone = new FakePhone()
    schedules = new MockScheduleRepository()
    external = new MockExternalEventRepository()
    stored = new Map()
    const storage = {
      getItem: async (key: string) => stored.get(key) ?? null,
      setItem: async (key: string, value: string) => void stored.set(key, value),
    }
    useCase = new DeviceCalendarUseCase(() => phone, () => storage, schedules, external)
  })

  const choose = (importedIds: string[], isExporting: boolean) =>
    useCase.choose('me', 'couple', { importedIds, isExporting })
  const sync = () => useCase.sync('me', 'couple', NOW)
  const titles = () => phone.exported?.map(({ title }) => title)

  it('copies nothing until somebody chooses a calendar', async () => {
    const replaceMine = vi.spyOn(external, 'replaceMine')
    await sync()
    expect(replaceMine).not.toHaveBeenCalled()
    expect(phone.exported).toBeNull()
  })

  it('shows the chosen events to the couple and takes them back', async () => {
    await choose(['own'], false)
    const range = { start: new Date(2027, 0, 1), end: new Date(2027, 1, 1) }
    const seen = await useCase.getEvents('couple', range)
    expect(seen.data).toMatchObject([{ title: '치과', isExternal: true }])
    await choose([], false)
    expect(external.events).toEqual([])
    expect(phone.own).toHaveLength(1)
  })

  it('writes schedules once, however often it runs, and follows changes', async () => {
    const { data: dinner } = await schedules.create(schedule())
    await schedules.create(schedule({ title: '운동', recurrenceRule: 'FREQ=DAILY;COUNT=3' }))
    await choose([], true)
    await Promise.all([sync(), sync()])
    expect(titles()?.sort()).toEqual(['운동', '운동', '운동', '저녁'])
    expect(phone.writes).toBe(4)

    await schedules.update(dinner?.id ?? '', { title: '점심' })
    await sync()
    expect(titles()?.sort()).toEqual(['운동', '운동', '운동', '점심'])
    await schedules.delete(dinner?.id ?? '')
    await sync()
    expect(titles()).toHaveLength(3)
  })

  it('keeps the title and place of a secret off the phone calendar', async () => {
    await schedules.create(
      schedule({ title: '깜짝 선물', scheduleType: 'PRIVATE', locationData: { name: '백화점' } })
    )
    await choose([], true)
    expect(phone.exported).toMatchObject([{ title: '일정', place: null }])
  })

  it('does not offer its own calendar, and stays off once that is deleted on the phone', async () => {
    await choose([], true)
    expect((await useCase.getOptions('me')).data).toEqual({
      calendars: [{ id: 'own', title: '개인', color: '#34C759' }],
      importedIds: [],
      isExporting: true,
      calendarColors: {},
    })
    phone.exported = null
    expect((await sync()).error).toMatch(/지워져/)
    expect((await useCase.getOptions('me')).data?.isExporting).toBe(false)
  })

  it('imports native Apple Calendar colors and applies per-calendar custom overrides', async () => {
    const range = { start: new Date(2027, 0, 1), end: new Date(2027, 1, 1) }
    await choose(['own'], false)
    expect((await useCase.getEvents('couple', range)).data).toMatchObject([
      { title: '치과', color: '#34C759', isExternal: true },
    ])

    await useCase.choose('me', 'couple', {
      importedIds: ['own'],
      isExporting: false,
      calendarColors: { own: '#7C3AED' },
    })
    expect((await useCase.getEvents('couple', range)).data).toMatchObject([
      { title: '치과', color: '#7C3AED', isExternal: true },
    ])
    expect((await useCase.getOptions('me')).data?.calendarColors).toEqual({ own: '#7C3AED' })

    // Resetting the override falls back to the native Apple Calendar color.
    await useCase.choose('me', 'couple', {
      importedIds: ['own'],
      isExporting: false,
      calendarColors: {},
    })
    expect((await useCase.getEvents('couple', range)).data).toMatchObject([
      { title: '치과', color: '#34C759', isExternal: true },
    ])
  })

  it('stops showing events when the phone takes the access away, and resumes with it', async () => {
    await choose(['own'], true)
    phone.granted = false
    expect(await sync()).toEqual({ data: null, error: CALENDAR_ACCESS_DENIED })
    expect(external.events).toEqual([])
    expect((await useCase.getOptions('me')).error).toBe(CALENDAR_ACCESS_DENIED)
    phone.granted = true
    await sync()
    expect(external.events).toHaveLength(1)
  })

  it('takes back copies from before the app was installed again', async () => {
    external.events = [event('예전 일정')]
    await choose([], false)
    expect(external.events).toEqual([])
  })

  it('leaves the phone calendar when somebody signs out, also during a copy', async () => {
    await schedules.create(schedule())
    await choose(['own'], true)
    await Promise.all([sync(), useCase.clear()])
    expect(phone.exported).toBeNull()
    // Coming back brings it back.
    await sync()
    expect(titles()).toEqual(['저녁'])
  })

  it('tries again until what it wrote is gone, whoever signs in next', async () => {
    await schedules.create(schedule())
    await choose([], true)
    phone.granted = false
    expect((await useCase.clear()).error).toBe(CALENDAR_ACCESS_DENIED)
    phone.granted = true
    await useCase.sync('somebody else', 'their couple', NOW)
    expect(phone.exported).toBeNull()
  })

  it('keeps the choice of each person on a shared phone apart', async () => {
    await choose(['own'], false)
    expect((await useCase.getOptions('partner')).data?.importedIds).toEqual([])
  })
})

describe('what is copied from the phone', () => {
  it('fits the database, with the coming events first', () => {
    const many = Array.from({ length: 2001 }, (_, index) => event(`e${index}`, index === 0 ? 4 : 6))
    expect(toCopiedEvents(many, NOW)).toHaveLength(2000)
    expect(toCopiedEvents(many, NOW).some(({ title }) => title === 'e0')).toBe(false)
    expect(toCopiedEvents([event('  ')], NOW)[0].title).toBe('제목 없는 일정')
    expect([...toCopiedEvents([event('🎂'.repeat(300))], NOW)[0].title]).toHaveLength(200)
  })

  it('ends an all-day event at the midnight after its last day', () => {
    const start = new Date(2027, 0, 5)
    const next = new Date(2027, 0, 6)
    expect(toExclusiveDayEnd(start, new Date(2027, 0, 5, 23, 59, 59))).toEqual(next)
    expect(toExclusiveDayEnd(start, next)).toEqual(next)
    expect(toExclusiveDayEnd(start, start)).toEqual(next)
  })
})
