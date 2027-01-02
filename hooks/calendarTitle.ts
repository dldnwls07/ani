import { format } from 'date-fns'
import { ko } from 'date-fns/locale'
import { getHolidayName } from '@/domain/shared/holidays'
import type { CalendarView } from './useCalendar'

/** The two lines at the top of the calendar: what is shown, under the part that changes less often. */
export function getCalendarTitle(
  view: CalendarView,
  selectedDate: Date,
  calendarDays: readonly Date[]
): { overline: string; title: string } {
  const say = (date: Date, pattern: string) => format(date, pattern, { locale: ko })
  switch (view) {
    case 'day':
      return {
        overline: [say(selectedDate, 'yyyy년 EEEE'), getHolidayName(selectedDate)].filter(Boolean).join(' · '),
        title: say(selectedDate, 'M월 d일'),
      }
    case 'week': {
      const last = calendarDays[calendarDays.length - 1]
      return {
        overline: say(selectedDate, 'yyyy년 M월'),
        title: `${say(calendarDays[0], 'M.d')} – ${say(last, 'M.d')}`,
      }
    }
    case 'month':
    case 'agenda':
      return { overline: say(selectedDate, 'yyyy년'), title: say(selectedDate, 'M월') }
  }
}
