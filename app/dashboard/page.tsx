'use client'

import { motion } from 'framer-motion'
import { Calendar, Sparkles, LogOut, Bot, AlertCircle, Heart, Loader2 } from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'
import { useAuthStore } from '@/hooks/useAuthStore'
import { useCoupleStore } from '@/hooks/useCoupleStore'
import { useRealtimeSync } from '@/hooks/useRealtimeSync'
import { useDatePlannerStore } from '@/hooks/useDatePlannerStore'
import { useMyStatus, useSignOut } from '@/hooks/useSessionActions'
import { STATUS_LABELS } from '@/hooks/statusLabels'
import { getDaysTogether, getUpcomingMilestone } from '@/domain/couple/utils/anniversary'
import { formatLocalDate } from '@/domain/shared/localDate'
import { sanitizeExternalUrl } from '@/domain/shared/url'
import { BottomNav } from '@/components/BottomNav'

export default function DashboardPage() {
  const user = useAuthStore((s) => s.user)
  const couple = useCoupleStore((s) => s.couple)
  const partner = useCoupleStore((s) => s.partner)
  const openModal = useDatePlannerStore((s) => s.openModal)
  const { pendingStatus, error: statusError, updateStatus } = useMyStatus()

  const { signingOut, error: signOutError, signOut } = useSignOut()

  useRealtimeSync()

  if (!user || !couple) {
    return (
      <div className="h-screen flex flex-col items-center justify-center bg-white p-10 text-center">
        <motion.div animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1 }}>
          <Sparkles className="text-rose-400 w-12 h-12 mb-4" />
        </motion.div>
        <p className="text-sm font-bold text-gray-400 animate-pulse">상태를 동기화하고 있습니다...</p>
      </div>
    )
  }

  return (
    <div className="flex flex-col min-h-screen bg-gradient-to-b from-rose-50 to-white p-5 pt-8 space-y-6 pb-24">
      <header className="flex justify-between items-center">
        <div className="flex -space-x-3 items-center">
          <div className="w-10 h-10 rounded-full bg-rose-400 border-2 border-white flex items-center justify-center font-bold text-white shadow-sm overflow-hidden text-xs">
            {user.nickname[0] || '?'}
          </div>
          <div className="w-10 h-10 rounded-full bg-pink-300 border-2 border-white flex items-center justify-center font-bold text-white shadow-sm overflow-hidden text-xs">
            {partner?.nickname?.[0] || '?'}
          </div>
        </div>
        <div className="flex items-center space-x-4">
          <button
            onClick={() => void signOut()}
            disabled={signingOut}
            aria-busy={signingOut}
            aria-label="로그아웃"
            className="p-2 -m-2 text-gray-400 hover:text-gray-600"
          >
            {signingOut ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <LogOut className="w-5 h-5" />
            )}
          </button>
        </div>
      </header>

      {(() => {
        if (!couple.connectionDate) {
          return (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="relative overflow-hidden bg-white/70 backdrop-blur-xl border border-white/40 p-6 rounded-3xl shadow-xl shadow-rose-200/50"
            >
              <div className="absolute -top-10 -right-10 w-32 h-32 bg-rose-200 rounded-full blur-3xl opacity-50" />
              <h2 className="text-xs font-bold text-rose-400 uppercase tracking-widest">D-DAY</h2>
              <div className="flex items-baseline space-x-2 mt-1">
                <p className="text-4xl font-black text-gray-800">설정 필요</p>
                <p className="text-sm font-medium text-gray-400">사귄 날을 등록하세요</p>
              </div>
            </motion.div>
          )
        }

        const daysCount = getDaysTogether(couple.connectionDate)
        const upcoming = getUpcomingMilestone(couple.connectionDate)

        return (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex flex-col relative overflow-hidden bg-white/70 backdrop-blur-xl border border-white/40 p-6 rounded-3xl shadow-xl shadow-rose-200/50"
          >
            <div className="absolute -top-10 -right-10 w-32 h-32 bg-rose-200 rounded-full blur-3xl opacity-50" />
            <div className="relative z-10">
              <h2 className="text-xs font-bold text-rose-400 uppercase tracking-widest">D-DAY</h2>
              <div className="flex flex-col items-start mt-1">
                <div className="flex items-baseline space-x-2">
                  <p className="text-4xl font-black text-gray-800">D+{daysCount}</p>
                  <p className="text-sm font-medium text-gray-400">우리가 만난 지</p>
                </div>
                {upcoming && (
                  <div className="mt-4 flex items-center space-x-1.5 bg-rose-50/80 border border-rose-100 rounded-full px-3 py-1.5 shadow-sm">
                    <Sparkles className="w-3.5 h-3.5 text-rose-500" />
                    <p className="text-xs font-bold text-rose-500">
                      다가오는 {upcoming.label} (D-{upcoming.remainingDays === 0 ? 'DAY' : upcoming.remainingDays})
                    </p>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        )
      })()}

      <section className="bg-white rounded-[2rem] p-8 shadow-2xl shadow-rose-100/50 border border-rose-50 flex flex-col items-center relative overflow-hidden">
        <div className="absolute top-0 right-0 w-32 h-32 bg-pink-50 rounded-full -mr-16 -mt-16 blur-2xl" />

        <div className="relative">
          <div className="w-24 h-24 rounded-full bg-pink-100 border-4 border-white shadow-inner overflow-hidden flex items-center justify-center text-4xl">
            {(() => {
              const safeAvatar = sanitizeExternalUrl(partner?.avatarUrl)
              return safeAvatar ? (
                // The address is the person's own, so it is not on a list of hosts to optimize.
                <Image src={safeAvatar} alt="" width={96} height={96} unoptimized />
              ) : (
                <Heart className="w-10 h-10 text-rose-400" />
              )
            })()}
          </div>
          <motion.div
            initial={{ scale: 0.8 }}
            animate={{ scale: 1 }}
            className="absolute -bottom-2 -right-2 bg-white px-3 py-1.5 rounded-full shadow-lg border border-rose-100 text-[10px] font-bold flex items-center space-x-1.5"
          >
            <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
            <span className="text-gray-700">{partner?.statusMessage || '꿈꾸는 중..'}</span>
          </motion.div>
        </div>

        <p className="mt-6 text-sm text-gray-400 font-medium italic">
          &ldquo;{partner?.statusMessage || '연결을 기다리고 있어요'}&rdquo;
        </p>
      </section>

      <section className="space-y-3">
        <p className="text-xs font-bold text-gray-400 px-1">지금 나의 상태</p>
        {(statusError || signOutError) && (
          <div className="flex items-center gap-2 bg-red-50 border border-red-200 text-red-600 text-xs font-bold px-4 py-2.5 rounded-2xl">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{statusError || signOutError}</span>
          </div>
        )}
        <div className="flex overflow-x-auto space-x-2 pb-2 no-scrollbar">
          {STATUS_LABELS.map((status) => (
            <button
              key={status}
              onClick={() => void updateStatus(status)}
              disabled={pendingStatus !== null}
              aria-busy={pendingStatus === status}
              aria-pressed={user.statusMessage === status}
              className={`flex items-center gap-1.5 whitespace-nowrap px-4 py-2.5 rounded-2xl text-xs font-bold transition-all border ${
                user.statusMessage === status
                  ? 'bg-gray-800 text-white border-gray-800 shadow-md'
                  : 'bg-white text-gray-500 border-gray-100 hover:border-rose-200'
              }`}
            >
              {pendingStatus === status && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {status}
            </button>
          ))}
        </div>
      </section>

      <section className="pb-4">
        <Link
          href="/calendar"
          className="bg-white p-8 rounded-[2.5rem] shadow-sm border border-gray-100 flex items-center justify-between hover:border-rose-200 transition-all active:scale-[0.99] group"
        >
          <div className="flex items-center space-x-4">
            <div className="w-14 h-14 bg-rose-50 rounded-2xl flex items-center justify-center group-hover:bg-rose-100 transition-colors">
              <Calendar className="w-7 h-7 text-rose-500" />
            </div>
            <div>
              <span className="block text-lg font-black text-gray-800 tracking-tight">우리의 캘린더</span>
              <span className="block text-xs font-bold text-gray-400 mt-0.5">일정 관리하기</span>
            </div>
          </div>
          <div className="w-10 h-10 bg-gray-50 rounded-full flex items-center justify-center text-gray-300">
            <Calendar className="w-4 h-4" />
          </div>
        </Link>
      </section>

      <section className="pb-10">
        <button
          onClick={() => openModal(formatLocalDate(new Date()))}
          className="w-full py-8 bg-gradient-to-br from-indigo-600 via-purple-600 to-rose-400 rounded-[2.5rem] flex flex-col items-center justify-center space-y-3 text-white shadow-2xl shadow-purple-200 active:scale-[0.98] transition-all group relative overflow-hidden"
        >
          <div className="absolute top-0 right-0 p-4 opacity-20">
            <Sparkles className="w-20 h-20" />
          </div>

          <div className="w-16 h-16 bg-white/20 rounded-3xl flex items-center justify-center backdrop-blur-xl border border-white/30 shadow-inner">
            <Bot className="w-10 h-10 text-white" />
          </div>

          <div className="text-center">
            <span className="block text-xl font-black tracking-tight">AI 데이트 코스 조율하기</span>
            <span className="block text-xs font-bold text-white/70 mt-1">
              네이버/카카오 API 실시간 장소 추천
            </span>
          </div>

          <div className="flex items-center space-x-1.5 px-4 py-1.5 bg-white/10 rounded-full backdrop-blur-sm border border-white/10">
            <Sparkles className="w-3 h-3 text-yellow-300" />
            <span className="text-[10px] font-black uppercase tracking-widest text-white/90 underline underline-offset-4">
              Harness Engine v2.5
            </span>
          </div>
        </button>
      </section>

      <BottomNav />
    </div>
  )
}
