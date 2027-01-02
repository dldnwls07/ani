import { createServerClient } from '@/infrastructure/supabase/serverClient'
import { PlannerError } from '@/infrastructure/ai/plannerError'

export interface AuthenticatedUser {
  readonly id: string
}

/** Null when the token is not valid. Throws when that could not be found out. */
export type TokenVerifier = (token: string) => Promise<AuthenticatedUser | null>

export const verifySupabaseToken: TokenVerifier = async (token) => {
  const client = createServerClient()
  if (!client) throw new Error('Supabase is not configured.')

  const { data, error } = await client.auth.getUser(token)
  if (!error) return { id: data.user.id }
  const { status = 0 } = error
  if (status >= 400 && status < 500 && status !== 429) return null
  throw error
}

/** An outage is not the person's fault: a 401 would tell them to sign in again for nothing. */
export async function authenticate(
  req: Request,
  verifyToken: TokenVerifier
): Promise<{ userId: string; token: string }> {
  const header = req.headers.get('authorization') ?? ''
  const token = /^Bearer\s+(\S+)$/i.exec(header.trim())?.[1]
  if (!token) throw new PlannerError('로그인이 필요해요.', 401)

  const user = await verifyToken(token).catch((error: unknown) => {
    console.error('[AuthGuard] Token check failed:', error)
    throw new PlannerError('로그인을 확인하지 못했어요. 잠시 후 다시 시도해 주세요.', 503)
  })
  if (!user) throw new PlannerError('로그인이 만료됐어요. 다시 로그인해 주세요.', 401)
  return { userId: user.id, token }
}
