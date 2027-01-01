import { describe, expect, it } from 'vitest'
import {
  getDaysTogether,
  getUpcomingMilestone,
  listAnniversaries,
} from '@/domain/couple/utils/anniversary'

describe('anniversary rules', () => {
  const start = '2025-01-01'

  it('counts the first day as day 1', () => {
    expect(getDaysTogether(start, new Date(2025, 0, 1, 23, 59))).toBe(1)
    expect(getDaysTogether(start, new Date(2026, 11, 27, 9, 0))).toBe(726)
  })

  it('counts whole calendar days to the next milestone at any time of day', () => {
    const expected = { label: '2주년', remainingDays: 5 }
    expect(getUpcomingMilestone(start, new Date(2026, 11, 27, 0, 0))).toEqual(expected)
    expect(getUpcomingMilestone(start, new Date(2026, 11, 27, 23, 59))).toEqual(expected)
  })

  it('reports 0 days on the milestone itself and null after the last one', () => {
    expect(getUpcomingMilestone(start, new Date(2025, 3, 10, 18, 0))).toEqual({
      label: '100일',
      remainingDays: 0,
    })
    expect(getUpcomingMilestone(start, new Date(2036, 0, 1))).toBeNull()
  })

  it('lists the start date, 100-day steps and yearly dates', () => {
    const titles = listAnniversaries(start).map((a) => a.title)
    expect(titles).toHaveLength(21)
    expect(titles).toEqual(expect.arrayContaining(['만난 날', '100일', '1000일', '10주년']))
  })
})
