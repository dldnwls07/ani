import { describe, expect, it } from 'vitest'
import { ScheduleUseCase } from '@/application/schedule/usecases/ScheduleUseCase'
import { OccurrenceUpdate, Schedule } from '@/domain/schedule/entities/Schedule'
import { getAttendeeForViewer, toStoredAttendee } from '@/domain/schedule/utils/attendee'
import { MockExternalEventRepository } from '@/infrastructure/mock/repositories/MockExternalEventRepository'
import { MockScheduleRepository } from '@/infrastructure/mock/repositories/MockScheduleRepository'

const january = { start: new Date('2027-01-01T00:00Z'), end: new Date('2027-01-16T00:00Z') }

async function setup(scheduleType: Schedule['scheduleType'] = 'SHARED') {
  const useCase = new ScheduleUseCase(new MockScheduleRepository(), new MockExternalEventRepository())
  await useCase.createSchedule({
    coupleId: 'c',
    creatorId: 'a',
    title: 'secret plan',
    startDatetime: '2027-01-05T10:00:00.000Z',
    endDatetime: '2027-01-05T11:00:00.000Z',
    isAllDay: false,
    scheduleType,
    attendee: 'CREATOR',
    recurrenceRule: 'FREQ=WEEKLY',
    timeZone: 'Asia/Seoul',
  })
  const load = async () => (await useCase.getSchedules('c', january)).data ?? []
  return { useCase, load }
}

describe('changing one occurrence', () => {
  it('leaves the others alone, and can be changed again', async () => {
    const { useCase, load } = await setup()
    const [, second] = await load()
    await useCase.updateOccurrence(second, 'a', { title: 'moved' })
    await useCase.updateOccurrence((await load())[1], 'a', { title: 'moved again' })
    expect((await load()).map((s) => s.title)).toEqual(['secret plan', 'moved again'])
  })

  it('does not bring back an edited occurrence when it is deleted', async () => {
    const { useCase, load } = await setup()
    await useCase.updateOccurrence((await load())[1], 'a', { title: 'moved' })
    await useCase.cancelOccurrence((await load())[1], 'a')
    expect((await load()).map((s) => s.originalDate)).toEqual(['2027-01-05'])
  })

  it('stays private with its series', async () => {
    const { useCase, load } = await setup('PRIVATE')
    const [first] = await load()
    const wider = { scheduleType: 'SHARED' } as OccurrenceUpdate
    expect((await useCase.updateOccurrence(first, 'a', wider)).data?.scheduleType).toBe('PRIVATE')
  })

  it('ignores changes to what the series decides, on the first edit and on later ones', async () => {
    const { useCase, load } = await setup('PRIVATE')
    const tampered = {
      title: 'moved',
      coupleId: 'other',
      creatorId: 'other',
      scheduleType: 'SHARED',
      recurrenceRule: 'FREQ=DAILY',
      recurringScheduleId: 'other',
      originalDate: '2030-01-01',
    } as OccurrenceUpdate
    const expected = {
      title: 'moved',
      coupleId: 'c',
      creatorId: 'a',
      scheduleType: 'PRIVATE',
      recurringScheduleId: (await load())[0].id,
      originalDate: '2027-01-05',
    }
    for (let edit = 0; edit < 2; edit++) {
      const [first] = await load()
      const { data } = await useCase.updateOccurrence(first, 'a', tampered)
      expect(data).toMatchObject(expected)
      expect(data?.recurrenceRule).toBeUndefined()
    }
  })

  it('refuses a schedule that does not repeat', async () => {
    const { useCase, load } = await setup()
    const single = { ...(await load())[0], recurrenceRule: null, originalDate: null }
    const { data, error } = await useCase.updateOccurrence(single, 'a', { title: 'moved' })
    expect(data).toBeNull()
    expect(error).toContain('반복 일정')
  })

  it('keeps the person when the partner edits it', async () => {
    const { useCase, load } = await setup()
    const [first] = await load()
    const { data } = await useCase.updateOccurrence(first, 'b', { title: 'edited by b' })
    expect(data && getAttendeeForViewer(data, 'a')).toBe('ME')
    expect(data && getAttendeeForViewer(data, 'b')).toBe('PARTNER')
    expect(toStoredAttendee('PARTNER', false)).toBe('CREATOR')
  })
})
