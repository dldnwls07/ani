'use client'

import { useEffect } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { useAuthStore } from './useAuthStore'
import { useCoupleStore } from './useCoupleStore'
import { useSessionHydration } from './useSessionHydration'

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
  const { isAuthenticated, isInitialized } = useAuthStore()
  const couple = useCoupleStore((s) => s.couple)
  useSessionHydration({ isPaused: pathname === '/auth/callback' })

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
