import { describe, expect, it } from 'vitest'
import {
  doesScheduleOverlapDay,
  DURATION_PRESET_MINUTES,
  getDefaultRange,
  getDurationMinutes,
  getScheduleDaySpan,
  toEditableRange,
  toStoredRange,
  withDurationMinutes,
  withEndDate,
  withEndTime,
  withStartDate,
  withStartTime,
} from '@/domain/schedule/utils/scheduleDate'
import { FIVE_MINUTE_OPTIONS, HOUR_OPTIONS } from '@/domain/shared/localDate'

const at = (day: number, hours = 0, minutes = 0) => new Date(2026, 11, day, hours, minutes)
const times = (start: Date, end: Date) => ({
  startDatetime: start.toISOString(),
  endDatetime: end.toISOString(),
})

describe('schedule days', () => {
  it('treats the end as exclusive', () => {
    const untilMidnight = times(at(29, 22), at(30))
    expect(doesScheduleOverlapDay(untilMidnight, at(29))).toBe(true)
    expect(doesScheduleOverlapDay(untilMidnight, at(30))).toBe(false)
    expect(doesScheduleOverlapDay(times(at(30), at(30)), at(30))).toBe(true)
  })

  it('numbers the days of a trip', () => {
    const trip = times(at(29), new Date(2026, 11, 31, 23, 59, 59, 999))
    expect(getScheduleDaySpan(trip, at(30, 15))).toEqual({ dayNumber: 2, dayCount: 3 })
    expect(getScheduleDaySpan(times(at(29, 22), at(30)), at(29))).toEqual({
      dayNumber: 1,
      dayCount: 1,
    })
  })
})

describe('editing a schedule range', () => {
  const dinner = { start: at(29, 19), end: at(29, 21) }

  it('keeps the duration when the start moves', () => {
    expect(withStartTime(dinner, '23:00')).toEqual({ start: at(29, 23), end: at(30, 1) })
    expect(withStartDate(dinner, at(31))).toEqual({ start: at(31, 19), end: at(31, 21) })
  })

  it('crosses midnight and comes back when a short schedule changes its end time', () => {
    const overnight = withEndTime(dinner, '01:00')
    expect(overnight.end).toEqual(at(30, 1))
    expect(withEndTime(overnight, '22:00').end).toEqual(at(29, 22))
  })

  it('keeps the last day of a longer schedule', () => {
    const trip = withEndDate(dinner, at(31))
    expect(trip.end).toEqual(at(31, 21))
    expect(withEndTime(trip, '10:00').end).toEqual(at(31, 10))
  })

  it('stores whole days for all-day schedules and rejects an end before the start', () => {
    const trip = withEndDate(dinner, at(31))
    expect(toStoredRange(trip, true)).toEqual({
      start: at(29),
      end: new Date(2027, 0, 1),
    })
    expect(toStoredRange(withEndDate(dinner, at(28)), true)).toBeNull()
    expect(toStoredRange(withEndDate(dinner, at(28)), false)).toBeNull()
  })

  it('starts tomorrow when the next half hour is past midnight', () => {
    expect(getDefaultRange(at(29), at(29, 23, 45))).toEqual({ start: at(30), end: at(30, 1) })
    expect(getDefaultRange(at(29), at(29, 14, 10))).toEqual({
      start: at(29, 14, 30),
      end: at(29, 15, 30),
    })
    expect(getDefaultRange(at(31), at(29, 14, 10)).start).toEqual(at(31, 14, 30))
  })

  it('edits an all-day schedule on its last day with daytime hours and stores it unchanged', () => {
    const editable = toEditableRange({ ...times(at(29), at(31)), isAllDay: true })
    expect(editable).toEqual({ start: at(29, 9), end: at(30, 10) })
    expect(toStoredRange(editable, true)).toEqual({ start: at(29), end: at(31) })
  })

  it('sets durations including crossing midnight and provides 5-minute clock options', () => {
    const late = { start: at(29, 23), end: at(30) }
    const extended = withDurationMinutes(late, 120)
    expect(extended).toEqual({ start: at(29, 23), end: at(30, 1) })
    expect(getDurationMinutes(extended)).toBe(120)
    expect(DURATION_PRESET_MINUTES).toEqual([60, 120, 180])
    expect(HOUR_OPTIONS).toHaveLength(24)
    expect(HOUR_OPTIONS[0]).toBe('00')
    expect(HOUR_OPTIONS[23]).toBe('23')
    expect(FIVE_MINUTE_OPTIONS).toEqual([
      '00',
      '05',
      '10',
      '15',
      '20',
      '25',
      '30',
      '35',
      '40',
      '45',
      '50',
      '55',
    ])
  })
})
