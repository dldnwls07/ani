'use client'

import { useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import { useOAuthCallback } from '@/hooks/useOAuthCallback'

export default function AuthCallbackPage() {
  const router = useRouter()
  const { error } = useOAuthCallback(
    useCallback(
      (hasCouple: boolean) => router.replace(hasCouple ? '/dashboard' : '/onboarding'),
      [router]
    )
  )

  if (error) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center space-y-4">
        <p className="text-sm font-bold text-red-500">{error}</p>
        <button
          type="button"
          onClick={() => router.replace('/login')}
          className="px-5 py-2.5 bg-rose-500 text-white text-xs font-bold rounded-xl"
        >
          로그인으로 돌아가기
        </button>
      </div>
    )
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center">
      <Loader2 className="w-8 h-8 text-rose-400 animate-spin mb-3" />
      <p className="text-sm font-bold text-gray-400">로그인을 완료하고 있습니다...</p>
    </div>
  )
}
