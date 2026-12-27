'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import { authUseCase, sessionBootstrapUseCase } from '@/infrastructure/di/usecases'
import { useAuthStore } from '@/hooks/useAuthStore'
import { useCoupleStore } from '@/hooks/useCoupleStore'

export default function AuthCallbackPage() {
  const router = useRouter()
  const { setUser, setInitialized } = useAuthStore()
  const { setCouple, setPartner } = useCoupleStore()
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const startedRef = useRef(false)
  const isMountedRef = useRef(true)

  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
    }
  }, [])

  useEffect(() => {
    if (startedRef.current) return
    startedRef.current = true

    const completeOAuth = async () => {
      try {
        const params = new URLSearchParams(window.location.search)
        const oauthError = params.get('error_description') || params.get('error')
        if (oauthError) {
          if (isMountedRef.current) setErrorMessage(oauthError)
          return
        }

        const code = params.get('code')
        if (code) {
          const existing = await authUseCase.getSession()
          if (!existing.data) {
            const { error: exchangeError } = await authUseCase.exchangeCodeForSession(code)
            if (exchangeError) {
              // If Supabase auto-exchanged the URL code concurrently, verify session before failing
              const fallback = await authUseCase.getSession()
              if (!fallback.data) {
                if (isMountedRef.current) setErrorMessage(exchangeError)
                return
              }
            }
          }
        }

        const hydrated = await sessionBootstrapUseCase.hydrateSession()
        if (!isMountedRef.current) return

        if (hydrated.error || !hydrated.data || hydrated.data.status === 'unauthenticated') {
          setErrorMessage(hydrated.error ?? '로그인 세션을 확인하지 못했습니다.')
          return
        }

        setUser(hydrated.data.user)
        setCouple(hydrated.data.couple)
        setPartner(hydrated.data.partner)
        setInitialized(true)

        router.replace(hydrated.data.couple ? '/dashboard' : '/onboarding')
      } catch (err) {
        if (isMountedRef.current) {
          setErrorMessage(err instanceof Error ? err.message : '로그인 처리 중 오류가 발생했습니다.')
        }
      }
    }

    void completeOAuth()
  }, [router, setCouple, setInitialized, setPartner, setUser])

  if (errorMessage) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center space-y-4">
        <p className="text-sm font-bold text-red-500">{errorMessage}</p>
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
