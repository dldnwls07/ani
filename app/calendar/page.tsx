'use client'

import { motion } from 'framer-motion'
import { ChevronLeft, ChevronRight, Plus, MapPin, Clock, Sparkles, X, CalendarDays, Sun, Edit2, AlertCircle, Loader2 } from 'lucide-react'
import { format } from 'date-fns'
import { ko } from 'date-fns/locale'
import { useCalendar } from '@/hooks/useCalendar'
import { useAuthStore } from '@/hooks/useAuthStore'
import { useAnniversaries } from '@/hooks/useAnniversaries'
import { useSchedules } from '@/hooks/useSchedules'
import {
  getScheduleKey,
  getScheduleOwnerLabel,
  getScheduleRecurrenceLabel,
  getScheduleShortTime,
  getScheduleTimeLabel,
} from '@/hooks/scheduleLabels'
import { useScheduleForm } from '@/hooks/useScheduleForm'
import { BottomNav } from '@/components/BottomNav'
import { ScheduleFormModal } from '@/components/ScheduleFormModal'
import Link from 'next/link'
import { doesScheduleOverlapDay } from '@/domain/schedule/utils/scheduleDate'

export default function CalendarPage() {
  const {
    visibleRange,
    selectedDate,
    calendarDays,
    setSelectedDate,
    showNext,
    showPrevious,
    goToToday,
    formatTitle,
    isToday,
    isInPeriod,
    isSelected,
  } = useCalendar()
  const { user } = useAuthStore()

  const {
    schedules,
    error: scheduleError,
    isLoaded,
    retry,
  } = useSchedules(visibleRange)
  const form = useScheduleForm(selectedDate)

  const anniversaries = useAnniversaries()
  const pageError = scheduleError ?? anniversaries.error

  const selectedSchedules = selectedDate
    ? schedules.filter((s) => doesScheduleOverlapDay(s, selectedDate))
    : []

  const selectedAnniversary = anniversaries.titlesOn(selectedDate).join(', ')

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
            onClick={showPrevious}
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
            onClick={showNext}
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
          {scheduleError ? (
            <button onClick={retry} className="underline whitespace-nowrap">
              다시 시도
            </button>
          ) : (
            <button
              aria-label="알림 닫기"
              onClick={anniversaries.clearError}
              className="text-red-400 hover:text-red-600"
            >
              <X className="w-4 h-4" />
            </button>
          )}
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
          const anniversary = anniversaries.titlesOn(day).length > 0
          const isCurrentMonth = isInPeriod(day)
          const selected = isSelected(day)
          const today = isToday(day)

          return (
            <button
              type="button"
              key={idx}
              aria-label={format(day, 'M월 d일')}
              aria-pressed={selected}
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
            </button>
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
                  <span className="text-xs font-black text-amber-600">{selectedAnniversary}</span>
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
                const recurrence = getScheduleRecurrenceLabel(s)
                return (
                  <motion.div
                    key={getScheduleKey(s)}
                    initial={{ opacity: 0, x: 10 }}
                    animate={{ opacity: 1, x: 0 }}
                    onClick={() => form.openEdit(s)}
                    className="bg-white p-5 rounded-3xl border border-gray-100 shadow-sm hover:border-rose-200 active:bg-rose-50 transition-colors flex items-center space-x-4 group cursor-pointer"
                  >
                    <div className="w-12 h-12 bg-rose-50 rounded-2xl flex items-center justify-center text-rose-500 font-black text-xs shrink-0">
                      {isAllDaySchedule ? (
                        <Sun className="w-5 h-5" />
                      ) : (
                        getScheduleShortTime(s, selectedDate)
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <h4 className="font-extrabold text-gray-800 tracking-tight truncate">{s.title}</h4>
                      <div className="flex items-center space-x-2 mt-1 flex-wrap gap-y-1">
                        <span className="px-2 py-0.5 bg-gray-50 text-[10px] font-bold text-gray-500 rounded-full border border-gray-100 flex items-center gap-1">
                          <Clock className="w-3 h-3" /> {getScheduleTimeLabel(s, selectedDate)}
                        </span>
                        <span className="text-[10px] font-bold text-gray-500">
                          {getScheduleOwnerLabel(s, user?.id)}
                        </span>
                        {recurrence && (
                          <span className="text-[10px] font-bold text-gray-500">{recurrence}</span>
                        )}
                        {locationName && (
                          <span className="px-2 py-0.5 bg-rose-50/50 text-[10px] font-bold text-rose-400 rounded-full border border-rose-100/50 flex items-center gap-1">
                            <MapPin className="w-3 h-3" /> {locationName}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex space-x-1">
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
                    </div>
                  </motion.div>
                )
              })
            ) : !isLoaded ? (
              <p className="py-12 flex items-center justify-center gap-2 text-xs font-bold text-gray-400">
                <Loader2 className="w-4 h-4 animate-spin" />
                일정을 불러오고 있어요
              </p>
            ) : scheduleError ? null : (
              <div className="py-12 flex flex-col items-center justify-center text-center">
                <div className="w-16 h-16 bg-gray-100 rounded-3xl flex items-center justify-center text-gray-300 mb-4">
                  <CalendarDays className="w-8 h-8" />
                </div>
                <p className="text-xs font-bold text-gray-400">등록된 일정이 없어요</p>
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

      <ScheduleFormModal form={form} />

      <BottomNav
        datePlannerProps={{
          initialDate: format(selectedDate, 'yyyy-MM-dd'),
          initialSchedules: selectedSchedules,
        }}
      />
    </div>
  )
}
