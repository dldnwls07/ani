import { addDays, eachDayOfInterval } from 'date-fns'
import { describe, expect, it } from 'vitest'
import { getHolidayName } from '@/domain/shared/holidays'

/** Days that move to a working day when they fall on a weekend. The others only do so on a Sunday. */
const MOVES_FROM_SATURDAY = ['삼일절', '노동절', '어린이날', '부처님오신날', '제헌절', '광복절', '개천절', '한글날', '성탄절']
const isOff = (day: Date) => day.getDay() === 0 || day.getDay() === 6 || getHolidayName(day) !== undefined

describe('public holidays', () => {
  it.each([
    [2026, 22],
    [2027, 24],
    [2028, 18],
  ])('has every one of %i', (year, count) => {
    const days = eachDayOfInterval({ start: new Date(year, 0, 1), end: new Date(year, 11, 31) })
    const holidays = days.filter((day) => getHolidayName(day))
    expect(holidays).toHaveLength(count)

    // The law decides the substitute days, so they follow from the rest of the list.
    const expected = holidays
      .filter((day) => {
        const name = getHolidayName(day) ?? ''
        return name.endsWith('연휴') || name === '설날' || name === '추석'
          ? day.getDay() === 0
          : MOVES_FROM_SATURDAY.includes(name) && (day.getDay() === 0 || day.getDay() === 6)
      })
      .map((day) => {
        let next = addDays(day, 1)
        while (isOff(next) && getHolidayName(next) !== '대체공휴일') next = addDays(next, 1)
        return next.getTime()
      })
    const substitutes = holidays.filter((day) => getHolidayName(day) === '대체공휴일')
    // Chuseok takes the place of National Foundation Day in 2028.
    const replaced = year === 2028 ? [new Date(2028, 9, 5).getTime()] : []
    expect(substitutes.map((day) => day.getTime())).toEqual([...expected, ...replaced])
  })

  it('has none on other days', () => {
    expect(getHolidayName(new Date(2027, 0, 2))).toBeUndefined()
  })
})
