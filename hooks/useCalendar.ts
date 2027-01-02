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
  startOfDay,
  startOfMonth,
  startOfWeek,
} from 'date-fns'
import { ko } from 'date-fns/locale'
import { DateRange } from '@/domain/shared/types'

/** `day` and `week` are timetables. `agenda` lists the days of a month that have something on them. */
export type CalendarView = 'month' | 'week' | 'day' | 'agenda'

const getWeek = (date: Date) => eachDayOfInterval({ start: startOfWeek(date), end: endOfWeek(date) })

function getVisibleDays(view: CalendarView, selectedDate: Date): Date[] {
  if (view === 'week') return getWeek(selectedDate)
  if (view === 'day') return [startOfDay(selectedDate)]
  const start = startOfMonth(selectedDate)
  const end = endOfMonth(selectedDate)
  return view === 'agenda'
    ? eachDayOfInterval({ start, end })
    : eachDayOfInterval({ start: startOfWeek(start), end: endOfWeek(end) })
}

function getRangeFor(view: CalendarView, selectedDate: Date): DateRange {
  const days = getVisibleDays(view, selectedDate)
  // Going from day to day within a week should not wait for the network.
  const loadedDays = view === 'day' ? getWeek(selectedDate) : days
  return {
    start: loadedDays[0],
    end: addDays(loadedDays[loadedDays.length - 1], 1),
  }
}

export function useCalendar(initialDate?: Date) {
  const [view, setView] = useState<CalendarView>('month')
  // Only the visible days' schedules are loaded, so the selected day is always one of them.
  const [selectedDate, setSelectedDate] = useState(() => initialDate ?? new Date())
  const lastTodayRef = useRef(new Date())
  const calendarDays = useMemo(() => getVisibleDays(view, selectedDate), [view, selectedDate])
  const visibleRange = useMemo(() => getRangeFor(view, selectedDate), [view, selectedDate])
  const adjacentRanges = useMemo<readonly DateRange[]>(() => {
    if (view === 'day' || view === 'week') {
      return [
        getRangeFor(view, addWeeks(selectedDate, -1)),
        getRangeFor(view, addWeeks(selectedDate, 1)),
      ]
    }
    const monthStart = startOfMonth(selectedDate)
    return [
      getRangeFor(view, addMonths(monthStart, -1)),
      getRangeFor(view, addMonths(monthStart, 1)),
    ]
  }, [view, selectedDate])

  const showPeriod = (step: 1 | -1) => {
    const today = new Date()
    if (view === 'day' || view === 'week') {
      setSelectedDate((view === 'day' ? addDays : addWeeks)(selectedDate, step))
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
    adjacentRanges,
    setSelectedDate: (day: Date) => setSelectedDate(day),
    showNext: () => showPeriod(1),
    showPrevious: () => showPeriod(-1),
    followToday,
    goToToday: () => setSelectedDate(new Date()),
    formatTitle: () => format(selectedDate, 'yyyy년 M월', { locale: ko }),
    isToday: (date: Date) => isSameDay(date, new Date()),
    /** False for the days of neighbouring months that fill up the month grid. */
    isInPeriod: (date: Date) => view === 'day' || view === 'week' || isSameMonth(date, selectedDate),
    isSelected: (date: Date) => isSameDay(date, selectedDate),
  }
}
