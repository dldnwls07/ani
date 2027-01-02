import { describe, expect, it } from 'vitest'
import type { Schedule } from '@/domain/schedule/entities/Schedule'
import {
  fillsDay,
  getBusyMinutes,
  getMovedStart,
  layoutDay,
  toWholeDays,
  type TimetableSide,
} from '@/domain/schedule/utils/timetable'

const day = new Date(2027, 0, 5)
const at = (hours: number, minutes = 0, dayOfMonth = 5) =>
  new Date(2027, 0, dayOfMonth, hours, minutes).toISOString()

const schedule = (title: string, startDatetime: string, endDatetime: string, isAllDay = false): Schedule => ({
  id: title,
  title,
  startDatetime,
  endDatetime,
  isAllDay,
  coupleId: 'couple',
  creatorId: 'me',
  scheduleType: 'SHARED',
  createdAt: '',
  updatedAt: '',
})

const place = (schedules: Schedule[], sideOf?: (schedule: Schedule) => TimetableSide) =>
  layoutDay(schedules, day, sideOf).map(({ schedule: { title }, left, width }) => [title, left, width])

describe('fillsDay', () => {
  it.each([
    ['an all-day schedule', schedule('a', at(0), at(0, 0, 6), true), true],
    ['a day in the middle of a trip', schedule('b', at(9, 0, 4), at(18, 0, 6)), true],
    ['the last day of a trip', schedule('c', at(9, 0, 4), at(18)), false],
  ])('%s', (_name, item, expected) => expect(fillsDay(item, day)).toBe(expected))
})

describe('toWholeDays', () => {
  it('leaves the first and last part of a trip to the hours', () => {
    const trip = schedule('trip', at(18, 0, 4), at(10, 0, 6))
    expect(toWholeDays(trip)).toMatchObject({ startDatetime: at(0), endDatetime: at(0, 0, 6) })
  })

  it('has nothing for a schedule that fills no day', () => {
    expect(toWholeDays(schedule('night', at(18, 0, 4), at(10)))).toBeNull()
  })
})

describe('getBusyMinutes', () => {
  it('keeps the part that lies on the day and leaves out whole days', () => {
    const schedules = [
      schedule('night', at(22, 0, 4), at(1, 30)),
      schedule('until midnight', at(23), at(0, 0, 6)),
      schedule('holiday', at(0), at(0, 0, 6), true),
      schedule('other day', at(9, 0, 7), at(10, 0, 7)),
    ]
    expect(getBusyMinutes(schedules, day)).toEqual([
      { start: 0, end: 90 },
      { start: 1380, end: 1440 },
    ])
  })
})

describe('layoutDay', () => {
  it('gives a schedule the full width unless something overlaps it', () => {
    expect(place([schedule('a', at(9), at(10)), schedule('b', at(10), at(11))])).toEqual([
      ['a', 0, 1],
      ['b', 0, 1],
    ])
  })

  it('shares the width within a chain of overlaps and reuses a free lane', () => {
    const chain = [
      schedule('a', at(9), at(10)),
      schedule('b', at(9, 30), at(11)),
      schedule('c', at(10), at(12)),
      schedule('later', at(13), at(14)),
    ]
    expect(place(chain)).toEqual([
      ['a', 0, 0.5],
      ['b', 0.5, 0.5],
      ['c', 0, 0.5],
      ['later', 0, 1],
    ])
  })

  it('keeps each person in their own half', () => {
    const sides: Record<string, TimetableSide> = { me: 'LEFT', partner: 'RIGHT', us: 'BOTH' }
    const sideOf = ({ title }: Schedule) => sides[title]
    expect(
      place([schedule('partner', at(9), at(10)), schedule('us', at(12), at(13))], sideOf)
    ).toEqual([
      ['partner', 0.5, 0.5],
      ['us', 0, 1],
    ])
    expect(
      place([schedule('me', at(9), at(12)), schedule('us', at(10), at(11)), schedule('partner', at(11), at(13))], sideOf)
    ).toEqual([
      ['me', 0, 1 / 3],
      ['us', 1 / 3, 1 / 3],
      ['partner', 2 / 3, 1 / 3],
    ])
  })

  it('draws a short schedule long enough to read, also right before midnight', () => {
    const [noon, late] = layoutDay(
      [schedule('noon', at(12), at(12)), schedule('late', at(23, 50), at(0, 0, 6))],
      day
    )
    expect(noon.minutes).toEqual({ start: 720, end: 750 })
    expect(late.minutes).toEqual({ start: 1410, end: 1440 })
  })
})

describe('getMovedStart', () => {
  it.each([
    ['moves in quarters of an hour', 600, 20, 615],
    ['puts an odd start on a step', 607, 15, 615],
    ['stops at midnight', 30, -90, 0],
    ['stays on the day', 1400, 300, 1425],
    ['does not go back when it is moved later', 1430, 15, 1430],
    ['does not go on when it is moved earlier', 610, -1, 610],
  ])('%s', (_name, start, delta, expected) => expect(getMovedStart(start, delta)).toBe(expected))
})
