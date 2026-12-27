'use client'

import { useState, useEffect, useCallback, useMemo } from 'react'
import { motion } from 'framer-motion'
import { ChevronLeft, ChevronRight, Plus, MapPin, Clock, Sparkles, X, Trash2, CalendarDays, Sun, Edit2, AlertCircle } from 'lucide-react'
import { format, addDays, isSameDay, parseISO } from 'date-fns'
import { ko } from 'date-fns/locale'
import { useCalendar } from '@/hooks/useCalendar'
import { useAuthStore } from '@/hooks/useAuthStore'
import { useCoupleStore } from '@/hooks/useCoupleStore'
import { scheduleUseCase } from '@/infrastructure/di/usecases'
import { BottomNav } from '@/components/BottomNav'
import { ScheduleFormModal } from '@/components/ScheduleFormModal'
import Link from 'next/link'
import { supabaseBrowser } from '@/infrastructure/supabase/client'
import { Schedule } from '@/domain/schedule/entities/Schedule'
import { doesScheduleOverlapDay } from '@/domain/schedule/utils/scheduleDate'

function getNextHalfHour(): string {
  const now = new Date()
  let h = now.getHours()
  let m = now.getMinutes()
  if (m < 30) {
    m = 30
  } else {
    m = 0
    h = (h + 1) % 24
  }
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

function addOneHour(time: string): string {
  const [h, m] = time.split(':').map(Number)
  const newH = (h + 1) % 24
  return `${String(newH).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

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

  const [isAddOpen, setIsAddOpen] = useState(false)
  const [isEditOpen, setIsEditOpen] = useState(false)
  const [editingSchedule, setEditingSchedule] = useState<Schedule | null>(null)
  const [schedules, setSchedules] = useState<Schedule[]>([])
  const [pageError, setPageError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const [newTitle, setNewTitle] = useState('')
  const [newLocation, setNewLocation] = useState('')
  const [isAllDay, setIsAllDay] = useState(false)
  const [startTime, setStartTime] = useState(() => getNextHalfHour())
  const [endTime, setEndTime] = useState(() => addOneHour(getNextHalfHour()))

  const connectionDate = couple?.connectionDate
  const anniversaries = useMemo(() => {
    if (!connectionDate) return []
    const start = parseISO(connectionDate)
    const items = [{ date: start, title: '만난 날 💕' }]

    for (let i = 1; i <= 10; i++) {
      const days = i * 100
      items.push({ date: addDays(start, days - 1), title: `${days}일` })
    }

    for (let i = 1; i <= 10; i++) {
      const date = new Date(start)
      date.setFullYear(start.getFullYear() + i)
      items.push({ date, title: `${i}주년` })
    }

    return items
  }, [connectionDate])

  const fetchSchedules = useCallback(async () => {
    if (!couple) return
    const year = currentMonth.getFullYear()
    const month = currentMonth.getMonth() + 1
    const { data, error } = await scheduleUseCase.getMonthlySchedules(couple.id, year, month)
    if (error) {
      setPageError(`일정을 불러오지 못했습니다: ${error}`)
      return
    }
    setPageError(null)
    if (data) setSchedules(data)
  }, [couple, currentMonth])

  useEffect(() => {
    if (!couple) return
    let active = true
    const year = currentMonth.getFullYear()
    const month = currentMonth.getMonth() + 1

    void scheduleUseCase.getMonthlySchedules(couple.id, year, month).then(({ data, error }) => {
      if (!active) return
      if (error) {
        setPageError(`일정을 불러오지 못했습니다: ${error}`)
        return
      }
      setPageError(null)
      if (data) setSchedules(data)
    })

    return () => {
      active = false
    }
  }, [couple, currentMonth])

  useEffect(() => {
    if (!couple) return

    const handleUpdate = () => {
      void fetchSchedules()
    }
    window.addEventListener('schedule-updated', handleUpdate)

    const channel = supabaseBrowser
      .channel(`calendar-sync-${couple.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'schedules',
          filter: `couple_id=eq.${couple.id}`,
        },
        () => {
          void fetchSchedules()
        }
      )
      .subscribe()

    return () => {
      window.removeEventListener('schedule-updated', handleUpdate)
      supabaseBrowser.removeChannel(channel)
    }
  }, [couple, fetchSchedules])

  const openAddModal = useCallback(() => {
    setNewTitle('')
    setNewLocation('')
    setIsAllDay(false)
    setFormError(null)
    const next = getNextHalfHour()
    setStartTime(next)
    setEndTime(addOneHour(next))
    setEditingSchedule(null)
    setIsEditOpen(false)
    setIsAddOpen(true)
  }, [])

  const openEditModal = useCallback((schedule: Schedule) => {
    setEditingSchedule(schedule)
    setNewTitle(schedule.title)
    setNewLocation(schedule.locationData?.name || '')
    setIsAllDay(schedule.isAllDay)
    setFormError(null)

    const start = new Date(schedule.startDatetime)
    const end = new Date(schedule.endDatetime)
    setStartTime(format(start, 'HH:mm'))
    setEndTime(format(end, 'HH:mm'))

    setIsAddOpen(false)
    setIsEditOpen(true)
  }, [])

  const closeFormModal = useCallback(() => {
    setIsAddOpen(false)
    setIsEditOpen(false)
    setEditingSchedule(null)
    setFormError(null)
  }, [])

  const handleSaveSchedule = async () => {
    if (!newTitle.trim() || !user || !couple) return
    setSaving(true)
    setFormError(null)

    let startDatetime: string
    let endDatetime: string

    if (isAllDay) {
      const dayStart = new Date(selectedDate)
      dayStart.setHours(0, 0, 0, 0)
      const dayEnd = new Date(selectedDate)
      dayEnd.setHours(23, 59, 59, 999)
      startDatetime = dayStart.toISOString()
      endDatetime = dayEnd.toISOString()
    } else {
      const [sh, sm] = startTime.split(':').map(Number)
      const [eh, em] = endTime.split(':').map(Number)
      const start = new Date(selectedDate)
      start.setHours(sh, sm, 0, 0)
      const end = new Date(selectedDate)
      end.setHours(eh, em, 0, 0)
      if (end <= start) {
        end.setDate(end.getDate() + 1)
      }
      startDatetime = start.toISOString()
      endDatetime = end.toISOString()
    }

    const locationPayload = newLocation.trim() ? { name: newLocation.trim() } : null

    try {
      if (isEditOpen && editingSchedule) {
        const { data, error } = await scheduleUseCase.updateSchedule(editingSchedule.id, {
          title: newTitle.trim(),
          startDatetime,
          endDatetime,
          isAllDay,
          locationData: locationPayload,
        })
        if (error || !data) {
          setFormError(`일정 수정에 실패했습니다: ${error ?? '알 수 없는 오류'}`)
          return
        }
        setSchedules((prev) => prev.map((s) => (s.id === data.id ? data : s)))
        closeFormModal()
      } else {
        const { data, error } = await scheduleUseCase.createSchedule({
          coupleId: couple.id,
          creatorId: user.id,
          title: newTitle.trim(),
          description: '',
          startDatetime,
          endDatetime,
          isAllDay,
          scheduleType: 'SHARED',
          locationData: locationPayload,
        })
        if (error || !data) {
          setFormError(`일정 등록에 실패했습니다: ${error ?? '알 수 없는 오류'}`)
          return
        }
        setSchedules((prev) => [...prev, data])
        closeFormModal()
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : '일정 저장 중 오류가 발생했습니다.')
    } finally {
      setSaving(false)
    }
  }

  const handleDeleteSchedule = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation()
    if (!window.confirm('일정을 삭제하시겠습니까?')) return
    setPageError(null)
    const { error } = await scheduleUseCase.deleteSchedule(id)
    if (error) {
      setPageError(`일정 삭제에 실패했습니다: ${error}`)
      return
    }
    setSchedules((prev) => prev.filter((s) => s.id !== id))
  }

  const selectedSchedules = selectedDate
    ? schedules.filter((s) => doesScheduleOverlapDay(s, selectedDate))
    : []

  const selectedAnniversary = anniversaries.find((a) => isSameDay(a.date, selectedDate))

  return (
    <div className="flex flex-col h-screen bg-white overflow-hidden pb-24">
      <header className="p-6 pt-10 flex justify-between items-center bg-white shrink-0 shadow-sm border-b border-gray-50/50">
        <Link href="/dashboard" className="p-2 -ml-2 text-gray-400 hover:text-rose-400 transition-colors">
          <ChevronLeft className="w-6 h-6" />
        </Link>
        <div className="flex items-center space-x-1">
          <h1 className="text-xl font-black text-gray-800 tracking-tight">{formatTitle()}</h1>
        </div>
        <div className="flex space-x-1">
          <button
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
          <button onClick={() => setPageError(null)} className="text-red-400 hover:text-red-600">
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
              onClick={openAddModal}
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
                    onClick={() => openEditModal(s)}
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
                        onClick={(e) => {
                          e.stopPropagation()
                          openEditModal(s)
                        }}
                        className="p-2 text-gray-300 hover:text-rose-400"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      {canDelete && (
                        <button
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
                  onClick={openAddModal}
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
        isOpen={isAddOpen || isEditOpen}
        isEdit={isEditOpen}
        selectedDate={selectedDate}
        title={newTitle}
        location={newLocation}
        isAllDay={isAllDay}
        startTime={startTime}
        endTime={endTime}
        saving={saving}
        error={formError}
        onClose={closeFormModal}
        onTitleChange={setNewTitle}
        onLocationChange={setNewLocation}
        onToggleAllDay={() => setIsAllDay((prev) => !prev)}
        onStartTimeChange={setStartTime}
        onEndTimeChange={setEndTime}
        onSave={handleSaveSchedule}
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
