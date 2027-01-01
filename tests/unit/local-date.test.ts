import { describe, expect, it } from 'vitest'
import { getTimeRange } from '@/domain/shared/localDate'

const day = new Date(2026, 11, 29)

describe('getTimeRange', () => {
  it('uses the given end time', () => {
    expect(getTimeRange(day, '16:30', '18:00')).toEqual({
      start: new Date(2026, 11, 29, 16, 30),
      end: new Date(2026, 11, 29, 18, 0),
    })
  })

  it('ends on the next day when the end is not after the start', () => {
    expect(getTimeRange(day, '23:00', '01:00')?.end).toEqual(new Date(2026, 11, 30, 1, 0))
  })

  it('lasts one hour without a usable end time', () => {
    expect(getTimeRange(day, '14:00')?.end).toEqual(new Date(2026, 11, 29, 15, 0))
    expect(getTimeRange(day, '14:00', 'evening')?.end).toEqual(new Date(2026, 11, 29, 15, 0))
  })

  it('rejects an invalid start time', () => {
    expect(getTimeRange(day, '25:00')).toBeNull()
  })
})
