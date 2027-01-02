'use client'

import { Inter } from 'next/font/google'
import { Loader2 } from 'lucide-react'
import { SessionErrorNotice } from '@/components/SessionErrorNotice'
import { Toast } from '@/components/Toast'
import { useSessionSync } from '@/hooks/useSessionSync'

const inter = Inter({ subsets: ['latin'] })

export default function ClientLayout({ children }: { children: React.ReactNode }) {
  const { isAuthorized, failure } = useSessionSync()

  return (
    <body
      className={`${inter.className} min-h-screen max-w-md mx-auto relative bg-slate-50 shadow-2xl overflow-x-hidden`}
    >
      <main className="min-h-screen bg-white relative">
        {isAuthorized ? (
          children
        ) : failure ? (
          <SessionErrorNotice failure={failure} />
        ) : (
          <div className="min-h-screen flex flex-col items-center justify-center bg-white p-10 text-center">
            <Loader2 className="w-8 h-8 text-rose-400 animate-spin mb-3" />
            <p className="text-sm font-bold text-gray-400">세션을 확인하고 있습니다...</p>
          </div>
        )}
      </main>
      <Toast />
    </body>
  )
}
