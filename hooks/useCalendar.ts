import { useState, useMemo } from 'react'
import { format, startOfMonth, endOfMonth, startOfWeek, endOfWeek, eachDayOfInterval, isSameMonth, isSameDay, addMonths, subMonths } from 'date-fns'
import { ko } from 'date-fns/locale'

export function useCalendar() {
  // Only the visible month's schedules are loaded, so the selected day always belongs to it.
  const [selectedDate, setSelectedDate] = useState(() => new Date())
  const currentMonth = useMemo(() => startOfMonth(selectedDate), [selectedDate])

  const calendarDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(currentMonth))
    const end = endOfWeek(endOfMonth(currentMonth))
    return eachDayOfInterval({ start, end })
  }, [currentMonth])

  const showMonth = (month: Date) => {
    const today = new Date()
    setSelectedDate(isSameMonth(month, today) ? today : month)
  }
  const nextMonth = () => showMonth(addMonths(currentMonth, 1))
  const prevMonth = () => showMonth(subMonths(currentMonth, 1))
  const goToToday = () => setSelectedDate(new Date())

  return {
    currentMonth,
    selectedDate,
    calendarDays,
    setSelectedDate,
    nextMonth,
    prevMonth,
    goToToday,
    formatTitle: () => format(currentMonth, 'yyyy년 M월', { locale: ko }),
    isToday: (date: Date) => isSameDay(date, new Date()),
    isSameMonth: (date: Date) => isSameMonth(date, currentMonth),
    isSelected: (date: Date) => isSameDay(date, selectedDate)
  }
}
