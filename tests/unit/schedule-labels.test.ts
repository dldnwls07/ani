import { describe, expect, it } from 'vitest'
import { Schedule } from '@/domain/schedule/entities/Schedule'
import { getScheduleEndTime, getScheduleShortTime, getScheduleTimeLabel } from '@/hooks/scheduleLabels'

const day = (date: number, hours = 0) => new Date(2026, 11, date, hours)
const schedule = (start: Date, end: Date, isAllDay = false) =>
  ({
    startDatetime: start.toISOString(),
    endDatetime: end.toISOString(),
    isAllDay,
  }) as Schedule

describe('schedule labels', () => {
  it('describes one day, a night past midnight and a trip', () => {
    expect(getScheduleTimeLabel(schedule(day(29, 19), day(29, 21)), day(29))).toBe('19:00 – 21:00')

    const night = schedule(day(29, 19), day(30, 1))
    expect(getScheduleTimeLabel(night, day(30))).toBe('19:00 – 다음 날 01:00')
    expect(getScheduleShortTime(night, day(30))).toBe('이어짐')

    const trip = schedule(day(29, 9), day(31, 18))
    expect(getScheduleTimeLabel(trip, day(29))).toBe('09:00부터 · 1/3일')
    expect(getScheduleTimeLabel(trip, day(30))).toBe('종일 · 2/3일')
    expect(getScheduleTimeLabel(trip, day(31))).toBe('18:00까지 · 3/3일')
  })

  it('gives an end time only when the schedule starts and ends that day', () => {
    expect(getScheduleEndTime(schedule(day(29, 19), day(29, 21)), day(29))).toBe('21:00')
    expect(getScheduleEndTime(schedule(day(29, 9), day(31, 18)), day(30))).toBeNull()
  })
})
