'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Sparkles, Calendar } from 'lucide-react'
import { DatePlannerModal } from './DatePlannerModal'
import { GlobalPlannerOverlay } from './GlobalPlannerOverlay'
import { Schedule } from '@/domain/schedule/entities/Schedule'

interface BottomNavProps {
  onChatOpen?: () => void
  onDateOpen?: () => void
  datePlannerProps?: {
    initialDate?: string
    initialSchedules?: Schedule[]
  }
}

export function BottomNav(_props: BottomNavProps) {
  const pathname = usePathname()

  const isActive = (path: string) => pathname === path

  return (
    <>
      <nav className="fixed bottom-6 left-5 right-5 h-16 bg-white/80 backdrop-blur-2xl rounded-3xl border border-white/50 shadow-2xl flex items-center justify-around px-10 z-50 max-w-md mx-auto">
        <Link
          href="/dashboard"
          className={`flex flex-col items-center ${
            isActive('/dashboard') ? 'text-rose-500' : 'text-gray-400 hover:text-rose-400'
          } transition-colors`}
        >
          <Sparkles className="w-6 h-6" />
          <span className="text-[10px] font-bold mt-1">홈</span>
        </Link>
        <Link
          href="/calendar"
          className={`flex flex-col items-center ${
            isActive('/calendar') ? 'text-rose-500' : 'text-gray-400 hover:text-rose-400'
          } transition-colors`}
        >
          <Calendar className="w-6 h-6" />
          <span className="text-[10px] font-bold mt-1">달력</span>
        </Link>
      </nav>

      <GlobalPlannerOverlay />
      <DatePlannerModal />
    </>
  )
}
