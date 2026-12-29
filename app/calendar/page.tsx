'use client'

import { useMemo } from 'react'
import { motion } from 'framer-motion'
import { ChevronLeft, ChevronRight, Plus, MapPin, Clock, Sparkles, X, Trash2, CalendarDays, Sun, Edit2, AlertCircle } from 'lucide-react'
import { format, isSameDay } from 'date-fns'
import { ko } from 'date-fns/locale'
import { useCalendar } from '@/hooks/useCalendar'
import { useAuthStore } from '@/hooks/useAuthStore'
import { useCoupleStore } from '@/hooks/useCoupleStore'
import { useMonthlySchedules } from '@/hooks/useMonthlySchedules'
import { useScheduleForm } from '@/hooks/useScheduleForm'
import { listAnniversaries } from '@/domain/couple/utils/anniversary'
import { BottomNav } from '@/components/BottomNav'
import { ScheduleFormModal } from '@/components/ScheduleFormModal'
import Link from 'next/link'
import { doesScheduleOverlapDay } from '@/domain/schedule/utils/scheduleDate'

export default function CalendarPage() {
  const {
    currentMonth,
    selectedDate,
    calendarDays,
    setSelectedDate,
    nextMonth,
    prevMonth,
    goToToday,
    formatTitle,
    isToday,
    isSameMonth,
    isSelected,
  } = useCalendar()
  const { user } = useAuthStore()
  const { couple } = useCoupleStore()

  const {
    schedules,
    error: pageError,
    clearError,
    deleteSchedule,
  } = useMonthlySchedules(currentMonth)
  const form = useScheduleForm(selectedDate)

  const connectionDate = couple?.connectionDate
  const anniversaries = useMemo(
    () => (connectionDate ? listAnniversaries(connectionDate) : []),
    [connectionDate]
  )

  const handleDeleteSchedule = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation()
    if (!window.confirm('일정을 삭제하시겠습니까?')) return
    await deleteSchedule(id)
  }

  const selectedSchedules = selectedDate
    ? schedules.filter((s) => doesScheduleOverlapDay(s, selectedDate))
    : []

  const selectedAnniversary = anniversaries.find((a) => isSameDay(a.date, selectedDate))

  return (
    <div className="flex flex-col h-screen bg-white overflow-hidden pb-24">
      <header className="p-6 pt-10 flex justify-between items-center bg-white shrink-0 shadow-sm border-b border-gray-50/50">
        <Link aria-label="뒤로" href="/dashboard" className="p-2 -ml-2 text-gray-400 hover:text-rose-400 transition-colors">
          <ChevronLeft className="w-6 h-6" />
        </Link>
        <div className="flex items-center space-x-1">
          <h1 className="text-xl font-black text-gray-800 tracking-tight">{formatTitle()}</h1>
        </div>
        <div className="flex space-x-1">
          <button
            aria-label="이전 달"
            onClick={prevMonth}
            className="p-2 bg-gray-50 rounded-full text-gray-400 hover:bg-rose-50 hover:text-rose-400 transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            onClick={goToToday}
            className="px-3 py-1 bg-rose-50 text-rose-500 rounded-full text-[10px] font-black hover:bg-rose-100 transition-colors uppercase tracking-widest"
          >
            오늘
          </button>
          <button
            aria-label="다음 달"
            onClick={nextMonth}
            className="p-2 bg-gray-50 rounded-full text-gray-400 hover:bg-rose-50 hover:text-rose-400 transition-colors"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </header>

      {pageError && (
        <div className="mx-4 mt-3 flex items-center justify-between gap-2 bg-red-50 border border-red-200 text-red-600 text-xs font-bold px-4 py-2.5 rounded-2xl shrink-0">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{pageError}</span>
          </div>
          <button aria-label="알림 닫기" onClick={() => clearError()} className="text-red-400 hover:text-red-600">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-7 px-4 py-4 text-center text-[10px] font-black tracking-widest text-gray-400 uppercase shrink-0">
        {['일', '월', '화', '수', '목', '금', '토'].map((d) => (
          <div key={d}>{d}</div>
        ))}
      </div>

      <div className="grid grid-cols-7 px-4 gap-y-2 pb-4 shrink-0">
        {calendarDays.map((day, idx) => {
          const hasSchedule = schedules.some((s) => doesScheduleOverlapDay(s, day))
          const anniversary = anniversaries.find((a) => isSameDay(a.date, day))
          const isCurrentMonth = isSameMonth(day)
          const selected = isSelected(day)
          const today = isToday(day)

          return (
            <motion.div
              key={idx}
              whileTap={{ scale: 0.9 }}
              onClick={() => setSelectedDate(day)}
              className="relative aspect-square flex flex-col items-center justify-center cursor-pointer"
            >
              {selected && (
                <motion.div
                  layoutId="day-glow"
                  className="absolute inset-1.5 bg-rose-50 border border-rose-100 rounded-2xl z-0 shadow-sm shadow-rose-100"
                />
              )}

              <span
                className={`relative z-10 text-sm font-bold ${
                  !isCurrentMonth
                    ? 'text-gray-200'
                    : today
                      ? 'text-rose-500'
                      : selected
                        ? 'text-rose-600'
                        : 'text-gray-600'
                }`}
              >
                {format(day, 'd')}
              </span>

              <div className="absolute bottom-1.5 flex gap-0.5">
                {anniversary && <div className="w-1 h-1 bg-amber-400 rounded-full" />}
                {hasSchedule && (
                  <div className={`w-1 h-1 rounded-full ${selected ? 'bg-rose-400' : 'bg-gray-300'}`} />
                )}
              </div>

              {today && !selected && (
                <div className="absolute top-2.5 w-4 h-0.5 bg-rose-300/40 rounded-full" />
              )}
            </motion.div>
          )
        })}
      </div>

      <div className="flex-1 bg-gray-50/50 rounded-t-[3rem] border-t border-white shadow-2xl overflow-y-auto overscroll-contain">
        <div className="p-8 space-y-6 pb-48">
          <div className="flex justify-between items-center px-2">
            <div className="flex flex-col">
              <div className="flex items-center space-x-2">
                <span className="text-2xl font-black text-gray-800">{format(selectedDate, 'd')}일</span>
                <span className="text-sm font-bold text-gray-400">
                  {format(selectedDate, 'EEEE', { locale: ko })}
                </span>
              </div>
              {selectedAnniversary && (
                <div className="flex items-center gap-1 mt-1">
                  <Sparkles className="w-3 h-3 text-amber-500 fill-amber-200" />
                  <span className="text-xs font-black text-amber-600">{selectedAnniversary.title}</span>
                </div>
              )}
            </div>
            <button
              aria-label="일정 추가"
              onClick={form.openAdd}
              className="w-10 h-10 bg-rose-500 rounded-2xl flex items-center justify-center text-white shadow-lg shadow-rose-200 active:scale-90 transition-transform"
            >
              <Plus className="w-6 h-6" />
            </button>
          </div>

          <div className="space-y-3">
            {selectedSchedules.length > 0 ? (
              selectedSchedules.map((s) => {
                const isAllDaySchedule = s.isAllDay
                const locationName = s.locationData?.name
                const canDelete = Boolean(user && s.creatorId === user.id)
                return (
                  <motion.div
                    key={s.id}
                    initial={{ opacity: 0, x: 10 }}
                    animate={{ opacity: 1, x: 0 }}
                    onClick={() => form.openEdit(s)}
                    className="bg-white p-5 rounded-3xl border border-gray-100 shadow-sm hover:border-rose-200 transition-colors flex items-center space-x-4 group cursor-pointer"
                  >
                    <div className="w-12 h-12 bg-rose-50 rounded-2xl flex items-center justify-center text-rose-500 font-black text-xs shrink-0">
                      {isAllDaySchedule ? (
                        <Sun className="w-5 h-5" />
                      ) : (
                        format(new Date(s.startDatetime), 'HH:mm')
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <h4 className="font-extrabold text-gray-800 tracking-tight truncate">{s.title}</h4>
                      <div className="flex items-center space-x-2 mt-1 flex-wrap gap-y-1">
                        {isAllDaySchedule ? (
                          <span className="px-2 py-0.5 bg-amber-50 text-[10px] font-bold text-amber-500 rounded-full border border-amber-100 flex items-center gap-1">
                            <Sun className="w-3 h-3" /> 종일
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 bg-gray-50 text-[10px] font-bold text-gray-400 rounded-full border border-gray-100 flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {format(new Date(s.startDatetime), 'HH:mm')}
                            {' ~ '}
                            {format(new Date(s.endDatetime), 'HH:mm')}
                          </span>
                        )}
                        {locationName && (
                          <span className="px-2 py-0.5 bg-rose-50/50 text-[10px] font-bold text-rose-400 rounded-full border border-rose-100/50 flex items-center gap-1">
                            <MapPin className="w-3 h-3" /> {locationName}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex space-x-1 opacity-0 group-hover:opacity-100 transition-all">
                      <button
                        aria-label="일정 수정"
                        onClick={(e) => {
                          e.stopPropagation()
                          form.openEdit(s)
                        }}
                        className="p-2 text-gray-300 hover:text-rose-400"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      {canDelete && (
                        <button
                          aria-label="일정 삭제"
                          onClick={(e) => handleDeleteSchedule(s.id, e)}
                          className="p-2 text-gray-300 hover:text-rose-400"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </motion.div>
                )
              })
            ) : (
              <div className="py-12 flex flex-col items-center justify-center text-center">
                <div className="w-16 h-16 bg-gray-100 rounded-3xl flex items-center justify-center text-gray-300 mb-4">
                  <CalendarDays className="w-8 h-8" />
                </div>
                <p className="text-xs font-bold text-gray-400">등록된 일정이 없어요!</p>
                <button
                  onClick={form.openAdd}
                  className="mt-4 px-6 py-2 bg-white rounded-full border border-gray-100 text-[10px] font-black text-gray-400 hover:text-rose-400 hover:border-rose-100 transition-all"
                >
                  새 일정 추가하기
                </button>
              </div>
            )}
          </div>

          <div className="h-20" />
        </div>
      </div>

      <ScheduleFormModal
        isOpen={form.isOpen}
        isEdit={form.editing !== null}
        selectedDate={form.date}
        title={form.title}
        location={form.location}
        isAllDay={form.isAllDay}
        startTime={form.startTime}
        endTime={form.endTime}
        saving={form.saving}
        error={form.error}
        onClose={form.close}
        onTitleChange={form.setTitle}
        onLocationChange={form.setLocation}
        onToggleAllDay={form.toggleAllDay}
        onStartTimeChange={form.setStartTime}
        onEndTimeChange={form.setEndTime}
        onSave={() => void form.save()}
      />

      <BottomNav
        datePlannerProps={{
          initialDate: format(selectedDate, 'yyyy-MM-dd'),
          initialSchedules: selectedSchedules,
        }}
      />
    </div>
  )
}
