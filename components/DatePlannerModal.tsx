'use client'

import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Heart, Sparkles, Calendar, Check, X, Loader2, ArrowRight, ShieldCheck, Info, AlertCircle } from 'lucide-react'
import { scheduleUseCase } from '@/infrastructure/di/usecases'
import { useAuthStore } from '@/hooks/useAuthStore'
import { useCoupleStore } from '@/hooks/useCoupleStore'
import { useDatePlannerStore } from '@/hooks/useDatePlannerStore'
import { sanitizeExternalUrl } from '@/domain/shared/url'
import { format } from 'date-fns'
import { ko } from 'date-fns/locale'

function parseLocalDateString(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(year, month - 1, day, 0, 0, 0, 0)
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null
  }
  return date
}

function parseTimeParts(time: string): { hours: number; minutes: number } | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time.trim())
  if (!match) return null
  const hours = Number(match[1])
  const minutes = Number(match[2])
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null
  return { hours, minutes }
}

export function DatePlannerModal() {
  const { user } = useAuthStore()
  const { couple } = useCoupleStore()
  const { isModalOpen, closeModal, isGenerating, isVerified, result, targetDate, generate, clear } = useDatePlannerStore()
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [editedDate, setEditedDate] = useState<string | null>(null)
  const localDate = editedDate ?? targetDate ?? format(new Date(), 'yyyy-MM-dd')

  const handleClose = () => {
    setSaveError(null)
    setEditedDate(null)
    closeModal()
  }

  const handleGenerate = async () => {
    if (!couple || !localDate) return
    setSaveError(null)
    setEditedDate(null)
    generate(couple.id, localDate)
    closeModal()
  }

  const handleAddSchedules = async () => {
    if (!result || !user || !couple) return
    setSaving(true)
    setSaveError(null)

    try {
      const aiItems = result.items.filter((it) => it.isAI !== false)
      if (aiItems.length === 0) {
        setSaveError('등록할 추천 일정이 없습니다.')
        return
      }

      const baseDate = parseLocalDateString(localDate)
      if (!baseDate) {
        setSaveError('올바른 날짜를 선택해 주세요.')
        return
      }

      const failedPlaces: string[] = []
      let savedCount = 0

      for (const item of aiItems) {
        const parsedTime = parseTimeParts(item.time)
        if (!parsedTime) {
          failedPlaces.push(`${item.place}: 올바르지 않은 시간 형식(${item.time})`)
          continue
        }

        const startDate = new Date(baseDate)
        startDate.setHours(parsedTime.hours, parsedTime.minutes, 0, 0)

        const endDate = new Date(startDate)
        endDate.setHours(endDate.getHours() + 1)

        const { error } = await scheduleUseCase.createSchedule({
          coupleId: couple.id,
          creatorId: user.id,
          title: `${item.place} (AI 추천)`,
          description: item.recommendation,
          startDatetime: startDate.toISOString(),
          endDatetime: endDate.toISOString(),
          isAllDay: false,
          scheduleType: 'SHARED',
          locationData: { name: item.place },
        })

        if (error) {
          failedPlaces.push(`${item.place}: ${error}`)
        } else {
          savedCount += 1
        }
      }

      if (savedCount > 0) {
        window.dispatchEvent(new Event('schedule-updated'))
      }

      if (failedPlaces.length > 0) {
        setSaveError(
          `일정 저장에 실패했습니다 (${savedCount}/${aiItems.length}건 저장됨): ${failedPlaces[0]}`
        )
        return
      }

      alert('새로운 추천 일정이 캘린더에 등록되었습니다! 💕')
      clear()
      handleClose()
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : '일정 저장 중 오류가 발생했습니다.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <AnimatePresence>
      {isModalOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 backdrop-blur-md z-[200]"
            onClick={handleClose}
          />
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: '0%' }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 300 }}
            className="fixed inset-x-0 bottom-0 top-10 md:top-20 max-w-2xl mx-auto bg-gray-50 rounded-t-[3rem] shadow-2xl flex flex-col z-[201] overflow-hidden"
          >
            <div className="bg-white px-8 pt-8 pb-6 shrink-0 border-b border-gray-100">
              <div className="w-12 h-1.5 bg-gray-100 rounded-full mx-auto mb-6 md:hidden" />
              <div className="flex justify-between items-start">
                <div>
                  <h2 className="text-2xl font-black text-gray-800 flex items-center gap-2">
                    AI 코스 조율사 <Sparkles className="w-6 h-6 text-rose-400 fill-rose-100" />
                  </h2>
                  <p className="text-sm text-gray-400 font-bold mt-1">
                    {(() => {
                      const parsed = parseLocalDateString(localDate)
                      return parsed
                        ? `${format(parsed, 'M월 d일 (EEEE)', { locale: ko })} 데이트`
                        : '날짜를 선택해 주세요'
                    })()}
                  </p>
                </div>
                <button
                  onClick={handleClose}
                  className="p-3 bg-gray-50 rounded-2xl text-gray-400 hover:text-gray-600 transition-colors"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6 md:p-8 space-y-8 overscroll-contain">
              {!result && !isGenerating && (
                <div className="max-w-md mx-auto space-y-8 py-4">
                  <div className="bg-white p-8 rounded-[2.5rem] shadow-sm border border-gray-100">
                    <label className="text-[10px] font-black text-rose-400 uppercase tracking-[0.2em] block mb-4 px-1">
                      날짜 확인
                    </label>
                    <div className="flex items-center space-x-4 bg-gray-50 p-5 rounded-3xl border border-gray-100/50">
                      <Calendar className="w-6 h-6 text-rose-500" />
                      <input
                        type="date"
                        value={localDate}
                        onChange={(e) => setEditedDate(e.target.value)}
                        className="flex-1 bg-transparent text-lg text-gray-800 font-black focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="space-y-4">
                    <div className="flex items-center gap-2 px-2">
                      <Info className="w-4 h-4 text-rose-400" />
                      <p className="text-xs font-bold text-gray-400">
                        우리의 일정과 위시리스트를 바탕으로 장소를 추천해요.
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      {['무드 있는', '활동적인', '차분한', '색다른'].map((tag) => (
                        <div
                          key={tag}
                          className="p-5 bg-white border border-gray-100 rounded-[2rem] flex items-center justify-center space-x-2 text-gray-600 shadow-sm hover:border-rose-200 transition-all cursor-default"
                        >
                          <Check className="w-4 h-4 text-rose-400" />
                          <span className="text-sm font-black">{tag}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <button
                    onClick={handleGenerate}
                    disabled={!parseLocalDateString(localDate)}
                    className="w-full py-6 bg-rose-500 text-white font-black text-xl rounded-[2rem] shadow-xl shadow-rose-200 hover:bg-rose-600 active:scale-[0.98] transition-all flex items-center justify-center gap-3 disabled:opacity-50"
                  >
                    백그라운드에서 조율 시작하기 <ArrowRight className="w-6 h-6" />
                  </button>
                </div>
              )}

              {result && (
                <div className="max-w-2xl mx-auto space-y-8 pb-32">
                  {saveError && (
                    <div className="flex items-start gap-2.5 bg-red-50 border border-red-200 text-red-600 text-xs font-bold p-4 rounded-2xl">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{saveError}</span>
                    </div>
                  )}

                  <div className="bg-white p-8 rounded-[3rem] shadow-sm border border-gray-100 relative overflow-hidden">
                    {isVerified && (
                      <div className="absolute top-0 right-0 bg-green-500 px-6 py-2 rounded-bl-3xl flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-white" />
                        <span className="text-[10px] font-black text-white uppercase tracking-wider">
                          Harness Verified
                        </span>
                      </div>
                    )}
                    <div className="text-center space-y-3 mt-4">
                      <h3 className="text-2xl font-black text-gray-800 leading-tight">{result.title}</h3>
                      <div className="flex items-center justify-center gap-2">
                        <div className="h-[1px] w-8 bg-rose-200" />
                        <p className="text-sm font-bold text-rose-500">{result.reason}</p>
                        <div className="h-[1px] w-8 bg-rose-200" />
                      </div>
                    </div>
                  </div>

                  <div className="space-y-4">
                    {result.items.map((item, idx) => {
                      const isAI = item.isAI !== false
                      const safeMapUrl = sanitizeExternalUrl(item.mapUrl)
                      return (
                        <motion.div
                          key={idx}
                          initial={{ opacity: 0, y: 20 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: idx * 0.1 }}
                          className={`p-6 rounded-[2.5rem] border shadow-sm flex items-start gap-5 group transition-all ${
                            isAI
                              ? 'bg-white border-gray-100 hover:border-rose-200'
                              : 'bg-gray-50 border-gray-200 opacity-80'
                          }`}
                        >
                          <div className="flex flex-col items-center gap-2 shrink-0">
                            <div
                              className={`w-12 h-12 rounded-2xl flex items-center justify-center font-black text-xs ${
                                isAI ? 'bg-rose-50 text-rose-500' : 'bg-gray-200 text-gray-500'
                              }`}
                            >
                              {item.time}
                            </div>
                            {idx < result.items.length - 1 && (
                              <div className="w-0.5 h-12 bg-gray-100 rounded-full" />
                            )}
                          </div>

                          <div className="flex-1 min-w-0 pt-1">
                            <div className="flex items-center justify-between mb-2">
                              <span
                                className={`px-3 py-1 text-[10px] font-black rounded-full uppercase tracking-wider flex items-center gap-1 ${
                                  isAI ? 'bg-rose-50 text-rose-400' : 'bg-gray-200 text-gray-500'
                                }`}
                              >
                                {isAI ? <Sparkles className="w-3 h-3" /> : <Calendar className="w-3 h-3" />}
                                {isAI ? item.category : 'OUR SCHEDULE'}
                              </span>
                            </div>
                            <h4
                              className={`text-lg font-black flex items-center gap-2 truncate ${
                                isAI ? 'text-gray-800' : 'text-gray-500'
                              }`}
                            >
                              {item.place}
                            </h4>
                            <p
                              className={`text-sm font-bold mt-2 leading-relaxed ${
                                isAI ? 'text-gray-500' : 'text-gray-400 italic'
                              }`}
                            >
                              {item.recommendation}
                            </p>

                            {isAI && safeMapUrl && (
                              <a
                                href={safeMapUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 mt-3 px-3 py-1.5 bg-gray-50 text-[10px] font-black text-gray-400 hover:text-rose-500 hover:bg-rose-50 rounded-full border border-gray-100/50 transition-all"
                              >
                                {item.source === 'naver' ? '네이버 지도에서 보기' : '카카오 맵에서 보기'}
                                <ArrowRight className="w-3 h-3" />
                              </a>
                            )}
                          </div>
                        </motion.div>
                      )
                    })}
                  </div>
                </div>
              )}
            </div>

            {result && (
              <div className="bg-white p-8 pt-6 border-t border-gray-100 shrink-0 flex gap-4">
                <button
                  onClick={() => {
                    setSaveError(null)
                    setEditedDate(null)
                    clear()
                  }}
                  className="flex-1 py-5 bg-gray-50 text-gray-500 font-black rounded-[2rem] hover:bg-gray-100 transition-all active:scale-[0.98]"
                >
                  초기화
                </button>
                <button
                  onClick={handleAddSchedules}
                  disabled={saving}
                  className="flex-[2] py-5 bg-rose-500 text-white font-black rounded-[2rem] flex items-center justify-center gap-3 shadow-xl shadow-rose-200 hover:bg-rose-600 transition-all disabled:opacity-60 active:scale-[0.98]"
                >
                  {saving ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" /> 저장 중...
                    </>
                  ) : (
                    <>
                      <Heart className="w-5 h-5 fill-white" /> 추천 일정 추가
                    </>
                  )}
                </button>
              </div>
            )}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )
}
