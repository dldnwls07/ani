'use client'

import { useEffect, useState } from 'react'
import { Inter } from 'next/font/google'
import { Loader2 } from 'lucide-react'
import { useSessionSync } from '@/hooks/useSessionSync'

const inter = Inter({ subsets: ['latin'] })

export default function ClientLayout({ children }: { children: React.ReactNode }) {
  const [mounted, setMounted] = useState(false)
  const { isAuthorized } = useSessionSync()

  useEffect(() => {
    setMounted(true)
  }, [])

  return (
    <body
      className={`${inter.className} min-h-screen max-w-md mx-auto relative bg-slate-50 shadow-2xl overflow-x-hidden`}
    >
      <main
        className={`min-h-screen bg-white relative transition-opacity duration-300 ${
          mounted ? 'opacity-100' : 'opacity-0'
        }`}
      >
        {isAuthorized ? (
          children
        ) : (
          <div className="min-h-screen flex flex-col items-center justify-center bg-white p-10 text-center">
            <Loader2 className="w-8 h-8 text-rose-400 animate-spin mb-3" />
            <p className="text-sm font-bold text-gray-400">세션을 확인하고 있습니다...</p>
          </div>
        )}
      </main>
    </body>
  )
}
