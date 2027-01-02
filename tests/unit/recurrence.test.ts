import { describe, expect, it } from 'vitest'
import { Schedule } from '@/domain/schedule/entities/Schedule'
import {
  createRule,
  expandSchedules,
  formatRecurrenceRule,
  parseRecurrenceRule,
  startSeries,
} from '@/domain/schedule/utils/recurrence'
import { fromWallClock, toWallClock } from '@/domain/shared/timeZone'

const series = (fields: Partial<Schedule>): Schedule => ({
  id: 'series',
  coupleId: 'c',
  creatorId: 'a',
  title: 'date night',
  startDatetime: '2026-12-29T10:00:00.000Z',
  endDatetime: '2026-12-29T12:00:00.000Z',
  isAllDay: false,
  scheduleType: 'SHARED',
  recurrenceRule: 'FREQ=WEEKLY',
  timeZone: 'Asia/Seoul',
  createdAt: '',
  ...fields,
})
const range = (start: string, end: string) => ({ start: new Date(start), end: new Date(end) })
const starts = (schedules: Schedule[]) => schedules.map((s) => s.startDatetime.slice(0, 16))
const january = range('2027-01-01T00:00Z', '2027-02-01T00:00Z')

describe('recurrence rules', () => {
  it('reads and writes the stored form', () => {
    const value = 'FREQ=WEEKLY;INTERVAL=2;UNTIL=20271231'
    const rule = parseRecurrenceRule(value)
    expect(rule).toEqual({ ...createRule('WEEKLY', 2), until: '2027-12-31' })
    expect(rule && formatRecurrenceRule(rule)).toBe(value)
    expect(parseRecurrenceRule('FREQ=SECONDLY')).toBeNull()
  })

  it('refuses days that do not exist and intervals it could not read back', () => {
    expect(parseRecurrenceRule('FREQ=DAILY;UNTIL=20260231')).toBeNull()
    const rule = createRule('DAILY')
    expect(() => formatRecurrenceRule({ ...rule, interval: 0 })).toThrow(RangeError)
    expect(() => formatRecurrenceRule({ ...rule, until: '2026-02-31' })).toThrow(RangeError)
  })
})

describe('weekdays, nth weekdays and counts', () => {
  it.each([
    ['FREQ=WEEKLY;BYDAY=MO,WE,FR', { weekdays: [1, 3, 5] }],
    ['FREQ=WEEKLY;BYDAY=SU,SA;COUNT=10', { weekdays: [0, 6], count: 10 }],
    ['FREQ=MONTHLY;BYDAY=2SA', { frequency: 'MONTHLY', weekdays: [6], monthWeek: 2 }],
    ['FREQ=MONTHLY;BYDAY=-1FR', { frequency: 'MONTHLY', weekdays: [5], monthWeek: -1 }],
  ])('reads and writes %s', (value, expected) => {
    const rule = parseRecurrenceRule(value)
    expect(rule).toEqual({ ...createRule('WEEKLY'), ...expected })
    expect(rule && formatRecurrenceRule(rule)).toBe(value)
  })

  it.each([
    'FREQ=DAILY;BYDAY=MO',
    'FREQ=WEEKLY;BYDAY=2MO',
    'FREQ=WEEKLY;BYDAY=XX',
    'FREQ=MONTHLY;BYDAY=SA',
    'FREQ=MONTHLY;BYDAY=2SA,2SU',
    'FREQ=MONTHLY;BYDAY=5SA',
    'FREQ=DAILY;COUNT=0',
    'FREQ=DAILY;COUNT=1000',
    'FREQ=DAILY;UNTIL=20270101;COUNT=3',
  ])('refuses %s', (value) => expect(parseRecurrenceRule(value)).toBeNull())

  // 2026-12-29 is a Tuesday.
  const days = (recurrenceRule: string, fields: Partial<Schedule> = {}) =>
    expandSchedules([series({ recurrenceRule, ...fields })], january).map((s) => s.startDatetime.slice(8, 10))

  it('repeats on several weekdays', () => {
    expect(days('FREQ=WEEKLY;BYDAY=TU,FR')).toEqual(['01', '05', '08', '12', '15', '19', '22', '26', '29'])
    // The Sunday belongs to the week of the Tuesday before it.
    expect(days('FREQ=WEEKLY;INTERVAL=2;BYDAY=SU,TU')).toEqual(['03', '12', '17', '26', '31'])
  })

  it('repeats on the nth or last weekday of a month', () => {
    const onThe = (day: string) => ({ startDatetime: `${day}T10:00:00.000Z`, endDatetime: `${day}T12:00:00.000Z` })
    const year = range('2027-01-01T00:00Z', '2027-07-01T00:00Z')
    const expand = (recurrenceRule: string, day: string) =>
      expandSchedules([series({ recurrenceRule, ...onThe(day) })], year).map((s) => s.startDatetime.slice(5, 10))
    expect(expand('FREQ=MONTHLY;BYDAY=2SA', '2026-12-12')).toEqual([
      '01-09', '02-13', '03-13', '04-10', '05-08', '06-12',
    ])
    expect(expand('FREQ=MONTHLY;INTERVAL=2;BYDAY=-1SU', '2026-12-27')).toEqual(['02-28', '04-25', '06-27'])
  })

  it('counts every occurrence from the first on, changed and cancelled ones too', () => {
    expect(days('FREQ=WEEKLY;COUNT=3')).toEqual(['05', '12'])
    expect(days('FREQ=WEEKLY;BYDAY=TU,FR;COUNT=4')).toEqual(['01', '05', '08'])
    const cancelled = series({
      id: 'x',
      recurrenceRule: null,
      recurringScheduleId: 'series',
      originalDate: '2027-01-05',
      isCancelled: true,
    })
    const left = expandSchedules([series({ recurrenceRule: 'FREQ=WEEKLY;COUNT=3' }), cancelled], january)
    expect(starts(left)).toEqual(['2027-01-12T10:00'])
    // Months without a 31st are not counted.
    const monthly = series({
      recurrenceRule: 'FREQ=MONTHLY;COUNT=3',
      startDatetime: '2027-01-31T10:00:00.000Z',
      endDatetime: '2027-01-31T12:00:00.000Z',
    })
    expect(starts(expandSchedules([monthly], range('2027-01-01T00:00Z', '2028-01-01T00:00Z')))).toEqual([
      '2027-01-31T10:00',
      '2027-03-31T10:00',
      '2027-05-31T10:00',
    ])
  })

  it('starts a series on a day it repeats on', () => {
    const tuesday = range('2027-01-05T10:00Z', '2027-01-05T12:00Z')
    const weekly = { ...createRule('WEEKLY', 2), weekdays: [1, 3] }
    expect(startSeries(tuesday, weekly, 'Asia/Seoul')).toEqual({
      range: range('2027-01-06T10:00Z', '2027-01-06T12:00Z'),
      rule: weekly,
    })
    const monday = { ...createRule('WEEKLY'), weekdays: [1] }
    expect(startSeries(tuesday, monday, 'Asia/Seoul')).toEqual({
      range: range('2027-01-11T10:00Z', '2027-01-11T12:00Z'),
      rule: createRule('WEEKLY'),
    })
    const monthly = { ...createRule('MONTHLY'), weekdays: [6], monthWeek: 2 }
    expect(startSeries(range('2027-01-29T10:00Z', '2027-01-29T12:00Z'), monthly, 'Asia/Seoul').rule).toMatchObject({
      weekdays: [5],
      monthWeek: -1,
    })
  })
})

describe('expandSchedules', () => {
  it('unfolds a weekly series, long after it began, until its last day', () => {
    expect(starts(expandSchedules([series({})], january))).toEqual([
      '2027-01-05T10:00',
      '2027-01-12T10:00',
      '2027-01-19T10:00',
      '2027-01-26T10:00',
    ])
    const far = range('2036-12-30T00:00Z', '2037-01-01T00:00Z')
    expect(starts(expandSchedules([series({})], far))).toEqual(['2036-12-30T10:00'])
    const ending = series({ recurrenceRule: 'FREQ=WEEKLY;INTERVAL=2;UNTIL=20270126' })
    expect(starts(expandSchedules([ending], january))).toEqual([
      '2027-01-12T10:00',
      '2027-01-26T10:00',
    ])
  })

  it('keeps the clock time of the series zone across daylight saving', () => {
    const newYork = series({
      startDatetime: '2027-03-08T00:00:00.000Z',
      endDatetime: '2027-03-08T01:00:00.000Z',
      timeZone: 'America/New_York',
    })
    const march = range('2027-03-01T00:00Z', '2027-03-20T00:00Z')
    const found = expandSchedules([newYork], march)
    expect(starts(found)).toEqual(['2027-03-08T00:00', '2027-03-14T23:00'])
    expect(found.map((s) => s.originalDate)).toEqual(['2027-03-07', '2027-03-14'])
  })

  it('does not hang on a date it cannot read', () => {
    expect(expandSchedules([series({ startDatetime: 'infinity' })], january)).toEqual([])
  })

  it('does not unfold a series whose single occurrence is absurdly long', () => {
    const endless = series({ recurrenceRule: 'FREQ=DAILY', endDatetime: '9999-12-31T00:00:00.000Z' })
    expect(expandSchedules([endless], january)).toEqual([endless])
  })

  it('skips months without the day', () => {
    const monthly = series({
      startDatetime: '2027-01-31T03:00:00.000Z',
      endDatetime: '2027-01-31T04:00:00.000Z',
      recurrenceRule: 'FREQ=MONTHLY',
    })
    const spring = range('2027-01-01T00:00Z', '2027-05-01T00:00Z')
    expect(starts(expandSchedules([monthly], spring))).toEqual([
      '2027-01-31T03:00',
      '2027-03-31T03:00',
    ])
  })

  it('replaces edited and cancelled occurrences, even when moved out of the range', () => {
    const exception = (originalDate: string, day: string, isCancelled = false) =>
      series({
        id: originalDate,
        startDatetime: `${day}T08:00:00.000Z`,
        endDatetime: `${day}T09:00:00.000Z`,
        recurrenceRule: null,
        recurringScheduleId: 'series',
        originalDate,
        isCancelled,
      })
    const stored = [
      series({}),
      exception('2027-01-05', '2027-01-06'),
      exception('2027-01-12', '2027-01-12', true),
      exception('2027-01-19', '2027-02-03'),
    ]
    expect(starts(expandSchedules(stored, january))).toEqual([
      '2027-01-06T08:00',
      '2027-01-26T10:00',
    ])
  })

  it('shows an occurrence that began before the range and leaves single schedules alone', () => {
    const single = series({ id: 'single', recurrenceRule: null })
    const during = range('2026-12-29T11:00Z', '2026-12-29T11:30Z')
    expect(expandSchedules([series({}), single], during).map((s) => s.id)).toEqual([
      'series',
      'single',
    ])
  })

  it('leaves out what ends exactly when the range begins', () => {
    const from = '2026-12-29T12:00:00.000Z'
    const after = range(from, '2026-12-29T13:00Z')
    const single = series({ id: 'single', recurrenceRule: null })
    const instant = { ...single, id: 'no length', startDatetime: from, endDatetime: from }
    expect(expandSchedules([series({}), single, instant], after).map((s) => s.id)).toEqual([
      'no length',
    ])
  })

  it('returns nothing for a range that is not a date', () => {
    expect(expandSchedules([series({})], range('nonsense', '2027-01-01'))).toEqual([])
    expect(expandSchedules([series({})], range('2027-01-01', 'nonsense'))).toEqual([])
  })
})

describe('time zones', () => {
  it('converts between instants and wall clocks', () => {
    const instant = new Date('2026-12-31T15:30:00.000Z')
    const seoul = toWallClock(instant, 'Asia/Seoul')
    expect(seoul.toISOString()).toBe('2027-01-01T00:30:00.000Z')
    expect(fromWallClock(seoul, 'Asia/Seoul')).toEqual(instant)
    expect(() => toWallClock(instant, 'Not/AZone')).not.toThrow()
  })
})
