import { describe, expect, it } from 'vitest'
import { ScheduleUseCase } from '@/application/schedule/usecases/ScheduleUseCase'
import { NewSchedule } from '@/domain/schedule/entities/Schedule'
import { MockScheduleRepository } from '@/infrastructure/mock/repositories/MockScheduleRepository'

const NOW = new Date('2027-01-13T03:00:00.000Z')
const at = (day: string, title: string, extra: Partial<NewSchedule> = {}): NewSchedule => ({
  coupleId: 'c',
  creatorId: 'a',
  title,
  startDatetime: `${day}T03:00:00.000Z`,
  endDatetime: `${day}T04:00:00.000Z`,
  isAllDay: false,
  scheduleType: 'SHARED',
  timeZone: 'Asia/Seoul',
  ...extra,
})

async function setup(schedules: NewSchedule[]) {
  const useCase = new ScheduleUseCase(new MockScheduleRepository())
  for (const schedule of schedules) await useCase.createSchedule(schedule)
  const search = async (text: string) => {
    const { data } = await useCase.searchSchedules('c', text, NOW)
    const toDays = (list: NewSchedule[]) => list.map((s) => `${s.startDatetime.slice(0, 10)} ${s.title}`)
    return data && { upcoming: toDays([...data.upcoming]), past: toDays([...data.past]) }
  }
  const on = async (day: string) => {
    const start = new Date(`${day}T00:00:00.000Z`)
    const { data } = await useCase.getSchedules('c', { start, end: new Date(start.getTime() + 86_400_000) })
    return data![0]
  }
  return { useCase, search, on }
}

describe('searching schedules', () => {
  it('looks at titles, places and notes, and puts what comes next first', async () => {
    const { search } = await setup([
      at('2027-03-01', 'Cafe tour'),
      at('2026-05-01', 'lunch', { locationData: { name: 'cafe onion' } }),
      at('2027-01-13', 'work', { description: 'then a CAFE' }),
      at('2026-12-01', 'old cafe'),
      at('2027-01-14', 'gym'),
    ])
    expect(await search('cafe')).toEqual({
      upcoming: ['2027-01-13 work', '2027-03-01 Cafe tour'],
      past: ['2026-12-01 old cafe', '2026-05-01 lunch'],
    })
  })

  it('answers a series once, with its nearest day that still takes place', async () => {
    const { useCase, search, on } = await setup([
      at('2027-01-06', 'yoga', { recurrenceRule: 'FREQ=WEEKLY' }),
    ])
    expect(await search('yoga')).toEqual({ upcoming: ['2027-01-13 yoga'], past: [] })

    await useCase.cancelOccurrence(await on('2027-01-13'), 'a')
    await useCase.updateOccurrence(await on('2027-01-20'), 'a', { title: 'yoga with friends' })
    expect(await search('yoga')).toEqual({ upcoming: ['2027-01-20 yoga with friends'], past: [] })
    expect(await search('friends')).toEqual({ upcoming: ['2027-01-20 yoga with friends'], past: [] })

    await useCase.updateOccurrence(await on('2027-01-20'), 'a', { title: 'rest' })
    expect(await search('yoga')).toEqual({ upcoming: ['2027-01-27 yoga'], past: [] })
  })

  it('shows the last day of a series that is over, and the first of one that is far away', async () => {
    const { search } = await setup([
      at('2026-12-01', 'course', { recurrenceRule: 'FREQ=WEEKLY;UNTIL=20261220' }),
      at('2029-06-01', 'course reunion', { recurrenceRule: 'FREQ=YEARLY' }),
    ])
    expect(await search('course')).toEqual({
      upcoming: ['2029-06-01 course reunion'],
      past: ['2026-12-15 course'],
    })
  })
})
