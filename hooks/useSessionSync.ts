'use client'

import { useEffect, useCallback, useRef } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { sessionBootstrapUseCase } from '@/infrastructure/di/usecases'
import { supabaseBrowser } from '@/infrastructure/supabase/client'
import { useAuthStore } from './useAuthStore'
import { useCoupleStore } from './useCoupleStore'
import { useDatePlannerStore } from './useDatePlannerStore'

const PUBLIC_PATHS = new Set(['/login', '/auth/callback'])
const COUPLE_REQUIRED_PREFIXES = ['/dashboard', '/calendar', '/wishlist']

export interface RouteAccessState {
  isAuthenticated: boolean
  hasCouple: boolean
}

export function resolveRouteRedirect(
  pathname: string,
  state: RouteAccessState
): string | null {
  if (pathname === '/auth/callback') {
    return null
  }

  if (pathname === '/login') {
    if (!state.isAuthenticated) return null
    return state.hasCouple ? '/dashboard' : '/onboarding'
  }

  if (!state.isAuthenticated) {
    return '/login'
  }

  if (pathname === '/onboarding') {
    return state.hasCouple ? '/dashboard' : null
  }

  const requiresCouple = COUPLE_REQUIRED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  )
  if (requiresCouple && !state.hasCouple) {
    return '/onboarding'
  }

  return null
}

export function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.has(pathname)
}

export function useSessionSync(): { isChecking: boolean; isAuthorized: boolean } {
  const pathname = usePathname() || '/'
  const router = useRouter()
  const { isAuthenticated, isInitialized, setUser, setInitialized, reset: resetAuth } =
    useAuthStore()
  const { couple, setCouple, setPartner, reset: resetCouple } = useCoupleStore()
  const syncSeqRef = useRef(0)
  const pathnameRef = useRef(pathname)

  useEffect(() => {
    pathnameRef.current = pathname
  }, [pathname])

  const clearAllSessionStores = useCallback(() => {
    resetAuth()
    resetCouple()
    useDatePlannerStore.getState().clear()
  }, [resetAuth, resetCouple])

  const syncSession = useCallback(async () => {
    const seq = ++syncSeqRef.current
    try {
      const { data, error } = await sessionBootstrapUseCase.hydrateSession()
      if (seq !== syncSeqRef.current) return

      if (error || !data || data.status === 'unauthenticated') {
        clearAllSessionStores()
      } else {
        setUser(data.user)
        setCouple(data.couple)
        setPartner(data.partner)
      }
    } catch {
      if (seq !== syncSeqRef.current) return
      clearAllSessionStores()
    } finally {
      if (seq === syncSeqRef.current) {
        setInitialized(true)
      }
    }
  }, [clearAllSessionStores, setCouple, setInitialized, setPartner, setUser])

  useEffect(() => {
    if (pathname !== '/auth/callback' && !isInitialized) {
      void syncSession()
    }
  }, [isInitialized, pathname, syncSession])

  useEffect(() => {
    let subscription: { unsubscribe: () => void } | null = null
    try {
      const { data } = supabaseBrowser.auth.onAuthStateChange((event) => {
        if (event === 'SIGNED_OUT') {
          syncSeqRef.current += 1
          clearAllSessionStores()
          setInitialized(true)
          return
        }
        if (pathnameRef.current === '/auth/callback') {
          return
        }
        if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
          void syncSession()
        }
      })
      subscription = data.subscription
    } catch {
      // Allow graceful rendering when env vars are absent during build/test
    }

    return () => {
      syncSeqRef.current += 1
      subscription?.unsubscribe()
    }
  }, [clearAllSessionStores, setInitialized, syncSession])

  const redirectTarget = isInitialized
    ? resolveRouteRedirect(pathname, {
        isAuthenticated,
        hasCouple: Boolean(couple),
      })
    : null

  useEffect(() => {
    if (redirectTarget) {
      router.replace(redirectTarget)
    }
  }, [redirectTarget, router])

  if (pathname === '/auth/callback') {
    return { isChecking: false, isAuthorized: true }
  }

  if (!isInitialized) {
    return { isChecking: true, isAuthorized: isPublicPath(pathname) }
  }

  return {
    isChecking: Boolean(redirectTarget),
    isAuthorized: redirectTarget === null,
  }
}
