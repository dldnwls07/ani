import { describe, expect, it } from 'vitest'
import { addDays } from 'date-fns'
import { layoutWeek, type MonthItem } from '@/hooks/monthLayout'

// 2027-01-03 is a Sunday.
const week = Array.from({ length: 7 }, (_, i) => new Date(2027, 0, 3 + i))

const item = (
  key: string,
  from: number,
  days = 1,
  extra: Partial<MonthItem> = {}
): MonthItem => ({
  key,
  title: key,
  tone: 'ME',
  startDatetime: new Date(2027, 0, from).toISOString(),
  endDatetime: addDays(new Date(2027, 0, from), days).toISOString(),
  isAllDay: true,
  ...extra,
})

const place = (items: MonthItem[]) =>
  layoutWeek(week, items, 2).segments.map((s) => [s.item.key, s.from, s.to, s.lane])

describe('layoutWeek', () => {
  it('draws a multi-day schedule as one segment', () => {
    expect(place([item('trip', 4, 3)])).toEqual([['trip', 1, 3, 0]])
  })

  it('clips a schedule that crosses the week', () => {
    expect(place([item('long', 1, 20)])).toEqual([['long', 0, 6, 0]])
  })

  it('leaves out other weeks', () => {
    expect(place([item('past', 1, 2), item('next', 10)])).toEqual([])
  })

  it('puts anniversaries, then longer schedules, on top', () => {
    const items = [item('short', 4), item('long', 4, 2), item('day', 4, 1, { tone: 'ANNIVERSARY' })]
    expect(place(items)).toEqual([
      ['day', 1, 1, 0],
      ['long', 1, 2, 1],
    ])
  })

  it('counts what does not fit on each day it covers', () => {
    const items = [item('a', 4, 2), item('b', 4, 2), item('c', 4, 2)]
    expect(layoutWeek(week, items, 2).hidden).toEqual([0, 1, 1, 0, 0, 0, 0])
  })

  it('reuses a lane once it is free', () => {
    expect(place([item('a', 3), item('b', 5)])).toEqual([
      ['a', 0, 0, 0],
      ['b', 2, 2, 0],
    ])
  })
})
