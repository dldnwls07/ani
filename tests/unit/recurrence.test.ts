import { describe, expect, it } from 'vitest'
import { Schedule } from '@/domain/schedule/entities/Schedule'
import {
  expandSchedules,
  formatRecurrenceRule,
  parseRecurrenceRule,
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
    expect(rule).toEqual({ frequency: 'WEEKLY', interval: 2, until: '2027-12-31' })
    expect(rule && formatRecurrenceRule(rule)).toBe(value)
    expect(parseRecurrenceRule('FREQ=SECONDLY')).toBeNull()
  })

  it('refuses days that do not exist and intervals it could not read back', () => {
    expect(parseRecurrenceRule('FREQ=DAILY;UNTIL=20260231')).toBeNull()
    const rule = { frequency: 'DAILY', interval: 1, until: null } as const
    expect(() => formatRecurrenceRule({ ...rule, interval: 0 })).toThrow(RangeError)
    expect(() => formatRecurrenceRule({ ...rule, until: '2026-02-31' })).toThrow(RangeError)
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
