import { useCallback, useMemo, useRef, useState } from 'react'
import {
  addDays,
  addMonths,
  addWeeks,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  startOfMonth,
  startOfWeek,
} from 'date-fns'
import { ko } from 'date-fns/locale'
import { DateRange } from '@/domain/shared/types'

/** `agenda` lists the days of a month that have something on them. */
export type CalendarView = 'month' | 'week' | 'agenda'

function getVisibleDays(view: CalendarView, selectedDate: Date): Date[] {
  if (view === 'week') {
    return eachDayOfInterval({ start: startOfWeek(selectedDate), end: endOfWeek(selectedDate) })
  }
  const start = startOfMonth(selectedDate)
  const end = endOfMonth(selectedDate)
  return view === 'agenda'
    ? eachDayOfInterval({ start, end })
    : eachDayOfInterval({ start: startOfWeek(start), end: endOfWeek(end) })
}

export function useCalendar(initialDate?: Date) {
  const [view, setView] = useState<CalendarView>('month')
  // Only the visible days' schedules are loaded, so the selected day is always one of them.
  const [selectedDate, setSelectedDate] = useState(() => initialDate ?? new Date())
  const lastTodayRef = useRef(new Date())
  const calendarDays = useMemo(() => getVisibleDays(view, selectedDate), [view, selectedDate])
  const visibleRange: DateRange = {
    start: calendarDays[0],
    end: addDays(calendarDays[calendarDays.length - 1], 1),
  }

  const showPeriod = (step: 1 | -1) => {
    const today = new Date()
    if (view === 'week') {
      setSelectedDate(addWeeks(selectedDate, step))
      return
    }
    const month = addMonths(startOfMonth(selectedDate), step)
    setSelectedDate(isSameMonth(month, today) ? today : month)
  }

  /** After midnight, moves to the new today unless another day was picked. */
  const followToday = useCallback(() => {
    const previous = lastTodayRef.current
    const today = new Date()
    if (isSameDay(previous, today)) return
    lastTodayRef.current = today
    setSelectedDate((selected) => (isSameDay(selected, previous) ? today : selected))
  }, [])

  return {
    view,
    setView,
    selectedDate,
    calendarDays,
    visibleRange,
    setSelectedDate: (day: Date) => setSelectedDate(day),
    showNext: () => showPeriod(1),
    showPrevious: () => showPeriod(-1),
    followToday,
    goToToday: () => setSelectedDate(new Date()),
    formatTitle: () => format(selectedDate, 'yyyy년 M월', { locale: ko }),
    isToday: (date: Date) => isSameDay(date, new Date()),
    /** False for the days of neighbouring months that fill up the month grid. */
    isInPeriod: (date: Date) => view === 'week' || isSameMonth(date, selectedDate),
    isSelected: (date: Date) => isSameDay(date, selectedDate),
  }
}
