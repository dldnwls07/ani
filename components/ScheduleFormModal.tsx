'use client'

import { motion, AnimatePresence } from 'framer-motion'
import { MapPin, Clock, X, CalendarDays, Sun, AlertCircle } from 'lucide-react'
import { format } from 'date-fns'
import { ko } from 'date-fns/locale'
import { HALF_HOUR_OPTIONS, parseLocalDateString } from '@/domain/shared/localDate'
import { useScheduleForm } from '@/hooks/useScheduleForm'
import { EditScopeChoice, ScheduleRepeatFields } from './ScheduleRepeatFields'

interface ScheduleFormModalProps {
  form: ReturnType<typeof useScheduleForm>
}

const DATE_INPUT_CLASS =
  'w-full px-3 py-3 bg-gray-50 rounded-xl border border-gray-100 text-sm font-bold text-gray-700 outline-none'

export function ScheduleFormModal({ form }: ScheduleFormModalProps) {
  const { isOpen, title, location, isAllDay, startTime, endTime, pending, error } = form
  const isEdit = form.editing !== null
  const dateFields = [
    { label: '시작 날짜', value: form.startDate, onChange: form.setStartDate },
    { label: '종료 날짜', value: form.endDate, onChange: form.setEndDate },
  ]

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/20 backdrop-blur-sm z-[100]"
            onClick={form.close}
          />
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: '0%' }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 300 }}
            className="fixed bottom-0 left-0 right-0 max-w-md mx-auto max-h-[92vh] overflow-y-auto bg-white rounded-t-[2rem] p-6 pb-10 z-[101] shadow-2xl"
          >
            <div className="w-10 h-1 bg-gray-200 rounded-full mx-auto mb-5" />

            <div className="flex justify-between items-center mb-5">
              <div>
                <h3 className="text-lg font-black text-gray-800">{isEdit ? '일정 수정' : '일정 등록'}</h3>
                <p className="text-xs font-semibold text-gray-400 mt-0.5">
                  <CalendarDays className="w-3 h-3 inline mr-1" />
                  {format(form.startDate, 'M월 d일 (EEEE)', { locale: ko })}
                </p>
              </div>
              <button
                aria-label="닫기"
                onClick={form.close}
                className="p-2 text-gray-300 hover:text-gray-500 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {error && (
              <div className="mb-4 flex items-center gap-2 bg-red-50 border border-red-200 text-red-600 text-xs font-bold px-3 py-2.5 rounded-xl">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <EditScopeChoice form={form} />

            <input
              type="text"
              value={title}
              onChange={(e) => form.setTitle(e.target.value)}
              placeholder="어떤 일정이 있나요?"
              className="w-full px-4 py-3.5 bg-gray-50 rounded-2xl border border-gray-100 focus:ring-2 focus:ring-rose-200 focus:border-transparent font-bold text-gray-800 placeholder:text-gray-300 mb-4 outline-none transition-all"
              autoFocus
            />

            <div className="flex items-center justify-between px-1 mb-4">
              <div className="flex items-center gap-2">
                <Sun className="w-4 h-4 text-amber-400" />
                <span className="text-sm font-bold text-gray-700">종일</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-label="종일"
                aria-checked={isAllDay}
                onClick={form.toggleAllDay}
                className={`relative w-11 h-6 rounded-full transition-colors duration-200 ease-in-out ${
                  isAllDay ? 'bg-rose-400' : 'bg-gray-200'
                }`}
              >
                <span
                  className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow-sm transition-transform duration-200 ease-in-out ${
                    isAllDay ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div className="flex gap-3 mb-4">
              {dateFields.map((field) => (
                <label key={field.label} className="flex-1 text-[10px] font-bold text-gray-400">
                  <span className="block mb-1.5 px-1">{field.label}</span>
                  <input
                    type="date"
                    value={format(field.value, 'yyyy-MM-dd')}
                    onChange={(e) => {
                      const day = parseLocalDateString(e.target.value)
                      if (day) field.onChange(day)
                    }}
                    className={DATE_INPUT_CLASS}
                  />
                </label>
              ))}
            </div>

            <AnimatePresence>
              {!isAllDay && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="overflow-hidden"
                >
                  <div className="flex items-center gap-3 mb-4">
                    <div className="flex-1">
                      <label className="block text-[10px] font-bold text-gray-400 uppercase mb-1.5 px-1">
                        시작
                      </label>
                      <div className="relative">
                        <Clock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-rose-300 pointer-events-none" />
                        <select
                          value={startTime}
                          onChange={(e) => form.setStartTime(e.target.value)}
                          className="w-full pl-9 pr-3 py-3 bg-gray-50 rounded-xl border border-gray-100 text-sm font-bold text-gray-700 appearance-none outline-none"
                        >
                          {HALF_HOUR_OPTIONS.map((t) => (
                            <option key={`start-${t}`} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <span className="text-gray-300 font-black mt-6">→</span>
                    <div className="flex-1">
                      <label className="block text-[10px] font-bold text-gray-400 uppercase mb-1.5 px-1">
                        종료
                      </label>
                      <div className="relative">
                        <Clock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-300 pointer-events-none" />
                        <select
                          value={endTime}
                          onChange={(e) => form.setEndTime(e.target.value)}
                          className="w-full pl-9 pr-3 py-3 bg-gray-50 rounded-xl border border-gray-100 text-sm font-bold text-gray-700 appearance-none outline-none"
                        >
                          {HALF_HOUR_OPTIONS.map((t) => (
                            <option key={`end-${t}`} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <div className="relative mb-6">
              <MapPin className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-300 pointer-events-none" />
              <input
                type="text"
                value={location}
                onChange={(e) => form.setLocation(e.target.value)}
                placeholder="장소를 입력하세요 (선택)"
                className="w-full pl-10 pr-4 py-3.5 bg-gray-50 rounded-2xl border border-gray-100 focus:ring-2 focus:ring-rose-200 focus:border-transparent text-sm font-bold text-gray-700 outline-none"
              />
            </div>

            <ScheduleRepeatFields form={form} />

            <textarea
              aria-label="메모"
              value={form.notes}
              onChange={(e) => form.setNotes(e.target.value)}
              placeholder="메모 (선택)"
              rows={2}
              className="w-full px-4 py-3 mb-4 bg-gray-50 rounded-2xl border border-gray-100 focus:ring-2 focus:ring-rose-200 focus:border-transparent text-sm font-bold text-gray-700 outline-none"
            />

            {form.canChangePrivacy && (
              <label className="flex items-center justify-between px-1 mb-4 text-sm font-bold text-gray-700">
                나만 보기 (상대에게 숨김)
                <input
                  type="checkbox"
                  checked={form.isPrivate}
                  onChange={form.togglePrivate}
                  className="w-5 h-5 accent-rose-400"
                />
              </label>
            )}

            <button
              onClick={() => void form.save()}
              disabled={!title.trim() || pending !== null}
              aria-busy={pending === 'save'}
              className={`w-full py-4 font-black text-lg rounded-2xl shadow-xl transition-all ${
                title.trim()
                  ? 'bg-rose-500 text-white shadow-rose-200'
                  : 'bg-gray-100 text-gray-300 shadow-none'
              }`}
            >
              {pending === 'save' ? '저장 중...' : isEdit ? '수정하기' : '등록하기'}
            </button>

            {form.canDelete && (
              <button
                onClick={() => {
                  if (window.confirm('일정을 삭제하시겠습니까?')) void form.remove()
                }}
                disabled={pending !== null}
                aria-busy={pending === 'remove'}
                className="w-full mt-2 py-3 text-sm font-bold text-gray-500 hover:text-rose-500"
              >
                {pending === 'remove'
                  ? '삭제 중...'
                  : !form.canChooseScope
                    ? '일정 삭제'
                    : form.scope === 'occurrence'
                      ? '이 일정만 삭제'
                      : '모든 반복 삭제'}
              </button>
            )}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )
}
