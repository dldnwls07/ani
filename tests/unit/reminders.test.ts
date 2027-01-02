import { describe, expect, it, vi } from 'vitest'
import { ReminderUseCase } from '@/application/schedule/usecases/ReminderUseCase'
import type { Schedule } from '@/domain/schedule/entities/Schedule'
import type { DeviceReminder } from '@/domain/schedule/ports/IReminderScheduler'
import { expandSchedules } from '@/domain/schedule/utils/recurrence'
import { getReminderRange, MAX_DEVICE_REMINDERS, planReminders } from '@/domain/schedule/utils/reminders'

const NOW = new Date(2027, 0, 5, 12)
const schedule = (changes: Partial<Schedule> = {}): Schedule => ({
  id: 's',
  coupleId: 'couple',
  creatorId: 'me',
  title: '저녁',
  startDatetime: new Date(2027, 0, 5, 18).toISOString(),
  endDatetime: new Date(2027, 0, 5, 20).toISOString(),
  isAllDay: false,
  scheduleType: 'SHARED',
  createdAt: '2027-01-01T00:00:00Z',
  ...changes,
})
const plan = (schedules: Schedule[], minutesBefore: number) =>
  planReminders(
    expandSchedules(schedules, getReminderRange(NOW)),
    [{ scheduleId: 's', minutesBefore }],
    NOW
  )

describe('planReminders', () => {
  it('rings before the start and says when and where', () => {
    expect(plan([schedule({ locationData: { name: '성수' } })], 10)).toEqual([
      { at: new Date(2027, 0, 5, 17, 50), title: '저녁', body: '1월 5일 (화) 오후 6:00 · 성수' },
    ])
  })

  it('leaves out what is over and what nobody asked for', () => {
    expect(plan([schedule()], 24 * 60)).toEqual([])
    expect(plan([schedule({ id: 'other' })], 10)).toEqual([])
  })

  it('keeps a secret off the locked screen', () => {
    const secret = schedule({ scheduleType: 'PRIVATE', locationData: { name: '백화점' } })
    expect(plan([secret], 10)[0]).toMatchObject({
      title: '일정 알림',
      body: '1월 5일 (화) 오후 6:00',
    })
  })

  it('counts an all-day schedule from 9 in the morning', () => {
    const allDay = schedule({
      isAllDay: true,
      startDatetime: new Date(2027, 0, 7).toISOString(),
      endDatetime: new Date(2027, 0, 8).toISOString(),
    })
    expect(plan([allDay], 0)[0]).toMatchObject({
      at: new Date(2027, 0, 7, 9),
      body: '1월 7일 (목) 종일',
    })
    // Set while it still had a time, which is what the form shows as well.
    expect(plan([allDay], 30)[0].at).toEqual(new Date(2027, 0, 7, 9))
    expect(plan([allDay], 1440)[0].at).toEqual(new Date(2027, 0, 6, 9))
  })

  it('follows a series with its moved and cancelled days, up to what iOS holds', () => {
    const daily = schedule({ recurrenceRule: 'FREQ=DAILY', timeZone: 'Asia/Seoul' })
    const day = (originalDate: string, changes: Partial<Schedule>) =>
      schedule({ id: originalDate, recurringScheduleId: 's', originalDate, ...changes })
    const planned = plan(
      [
        daily,
        day('2027-01-06', { startDatetime: new Date(2027, 0, 6, 19).toISOString() }),
        day('2027-01-07', { isCancelled: true }),
      ],
      0
    )
    expect(planned.slice(0, 3).map(({ at }) => at)).toEqual([
      new Date(2027, 0, 5, 18),
      new Date(2027, 0, 6, 19),
      new Date(2027, 0, 8, 18),
    ])
    expect(planned).toHaveLength(MAX_DEVICE_REMINDERS)
  })
})

describe('ReminderUseCase', () => {
  const setup = () => {
    const findMine = vi.fn().mockResolvedValue({
      data: [{ scheduleId: 's', minutesBefore: 10 }],
      error: null,
    })
    const findByRange = vi.fn().mockResolvedValue({ data: [schedule()], error: null })
    const device = { current: null as readonly DeviceReminder[] | null }
    const useCase = new ReminderUseCase(
      { findMine, save: vi.fn(), delete: vi.fn() },
      { findByRange } as never,
      () => ({
        requestPermission: async () => true,
        replaceAll: async (reminders) => void (device.current = reminders),
      })
    )
    return { useCase, findMine, device }
  }

  it('puts the planned alerts on the device', async () => {
    const { useCase, device } = setup()
    await useCase.sync('couple', NOW)
    expect(device.current).toHaveLength(1)
  })

  it('keeps the alerts from before when loading fails', async () => {
    const { useCase, findMine, device } = setup()
    findMine.mockResolvedValue({ data: null, error: 'offline' })
    expect(await useCase.sync('couple', NOW)).toEqual({ data: null, error: 'offline' })
    expect(device.current).toBeNull()
  })

  it('stays empty when signing out overtakes a running sync', async () => {
    const { useCase, findMine, device } = setup()
    let answer = (_: unknown) => {}
    findMine.mockReturnValue(new Promise((resolve) => (answer = resolve)))
    const syncing = useCase.sync('couple', NOW)
    await useCase.clear()
    answer({ data: [{ scheduleId: 's', minutesBefore: 10 }], error: null })
    await syncing
    expect(device.current).toEqual([])
  })
})
