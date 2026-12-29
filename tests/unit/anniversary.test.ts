import { describe, expect, it } from 'vitest'
import {
  getDaysTogether,
  getUpcomingMilestone,
  getMilestones,
  doesAnniversaryOccurOn,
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

  it('reports 0 days on the milestone itself and never runs out', () => {
    expect(getUpcomingMilestone(start, new Date(2025, 3, 10, 18, 0))).toEqual({
      label: '100일',
      remainingDays: 0,
    })
    expect(getUpcomingMilestone(start, new Date(2036, 0, 1))).toEqual({
      label: '11주년',
      remainingDays: 0,
    })
  })

  it('titles the start date, 100-day steps and yearly dates without a limit', () => {
    expect(getMilestones(start, new Date(2024, 11, 31))).toEqual([])
    expect(getMilestones(start, new Date(2025, 0, 1))).toEqual(['만난 날'])
    expect(getMilestones(start, new Date(2025, 3, 10))).toEqual(['100일'])
    expect(getMilestones(start, new Date(2025, 0, 1500))).toEqual(['1500일'])
    expect(getMilestones(start, new Date(2040, 0, 1))).toEqual(['15주년'])
    expect(getMilestones(start, new Date(2025, 0, 2))).toEqual([])
  })

  it('repeats a saved date every year from its first occurrence', () => {
    const birthday = { id: 'a', coupleId: 'c', title: '생일', date: '2024-02-29', isRecurring: true }
    expect(doesAnniversaryOccurOn(birthday, new Date(2023, 1, 28))).toBe(false)
    expect(doesAnniversaryOccurOn(birthday, new Date(2024, 1, 28))).toBe(false)
    expect(doesAnniversaryOccurOn(birthday, new Date(2024, 1, 29))).toBe(true)
    expect(doesAnniversaryOccurOn(birthday, new Date(2027, 1, 28))).toBe(true)
    expect(doesAnniversaryOccurOn({ ...birthday, isRecurring: false }, new Date(2028, 1, 29))).toBe(
      false
    )
  })
})
