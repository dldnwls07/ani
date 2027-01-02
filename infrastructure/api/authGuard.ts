import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

export interface AuthenticatedUser {
  id: string
  email?: string
}

export type TokenVerifier = (token: string) => Promise<AuthenticatedUser | null>

async function defaultVerifyToken(token: string): Promise<AuthenticatedUser | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !anonKey) {
    return null
  }

  const client = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data, error } = await client.auth.getUser(token)
  if (error || !data.user) {
    return null
  }
  return {
    id: data.user.id,
    email: data.user.email,
  }
}

let activeVerifier: TokenVerifier = defaultVerifyToken

export function setTokenVerifierForTesting(verifier: TokenVerifier | null): void {
  activeVerifier = verifier ?? defaultVerifyToken
}

export async function requireAuthenticatedUser(
  req: Request
): Promise<
  | { user: AuthenticatedUser; token: string; errorResponse: null }
  | { user: null; errorResponse: NextResponse }
> {
  const authHeader = req.headers.get('authorization') ?? ''
  const match = /^Bearer\s+(\S+)$/i.exec(authHeader.trim())
  const token = match?.[1]

  if (!token) {
    return {
      user: null,
      errorResponse: NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 }),
    }
  }

  try {
    const user = await activeVerifier(token)
    if (!user) {
      return {
        user: null,
        errorResponse: NextResponse.json({ error: '유효하지 않은 인증 세션입니다.' }, { status: 401 }),
      }
    }
    return { user, token, errorResponse: null }
  } catch {
    return {
      user: null,
      errorResponse: NextResponse.json({ error: '인증 확인 중 오류가 발생했습니다.' }, { status: 401 }),
    }
  }
}

interface RateBucket {
  count: number
  resetAt: number
}

const rateBuckets = new Map<string, RateBucket>()
const MAX_BUCKETS = 5000

export function resetRateLimiterForTesting(): void {
  rateBuckets.clear()
}

export function checkRateLimit(
  key: string,
  options: { limit: number; windowMs: number; now?: number }
): { allowed: true; errorResponse: null } | { allowed: false; errorResponse: NextResponse } {
  const now = options.now ?? Date.now()

  const existing = rateBuckets.get(key)
  if (!existing || existing.resetAt <= now) {
    if (!existing && rateBuckets.size >= MAX_BUCKETS) {
      rateBuckets.forEach((bucket, bucketKey) => {
        if (bucket.resetAt <= now) {
          rateBuckets.delete(bucketKey)
        }
      })
      if (rateBuckets.size >= MAX_BUCKETS) {
        const oldestKey = rateBuckets.keys().next().value
        if (oldestKey !== undefined) {
          rateBuckets.delete(oldestKey)
        }
      }
    }
    rateBuckets.set(key, { count: 1, resetAt: now + options.windowMs })
    return { allowed: true, errorResponse: null }
  }

  if (existing.count >= options.limit) {
    const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000))
    return {
      allowed: false,
      errorResponse: NextResponse.json(
        { error: '요청 한도를 초과했습니다. 잠시 후 다시 시도해 주세요.' },
        {
          status: 429,
          headers: { 'Retry-After': String(retryAfterSec) },
        }
      ),
    }
  }

  existing.count += 1
  return { allowed: true, errorResponse: null }
}
