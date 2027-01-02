import { NextResponse } from 'next/server'
import { isMapProvider, toPlaceSource } from '@/domain/user/entities/User'
import { PlannerError } from '@/infrastructure/ai/plannerError'
import { authenticate, TokenVerifier } from '@/infrastructure/api/authGuard'
import { RateLimit, RateLimiter } from '@/infrastructure/api/rateLimiter'

export interface GuardDeps {
  readonly verifyToken: TokenVerifier
  readonly rateLimiter: RateLimiter
}

interface HandlerOptions {
  /** Names the handler in logs, and keeps its limit apart from the others. */
  readonly name: string
  readonly rateLimit: RateLimit
  /** When true, only one request per account may run at a time on this server instance. */
  readonly singleFlight?: boolean
  /** What goes into `data`. A `PlannerError` is shown to the couple, anything else is not. */
  readonly handle: (body: Record<string, unknown>, token: string) => Promise<unknown>
}

export const badRequest = (message: string) => new PlannerError(message, 400)

export function parsePreferredSource(raw: unknown): 'naver' | 'kakao' | undefined {
  if (raw === undefined || raw === null) return undefined
  if (!isMapProvider(raw)) throw badRequest('지도 설정이 올바르지 않습니다.')
  return toPlaceSource(raw)
}

async function readJsonObject(req: Request): Promise<Record<string, unknown>> {
  const raw: unknown = await req.json().catch(() => {
    throw badRequest('JSON 본문을 해석할 수 없습니다.')
  })
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw badRequest('잘못된 요청 본문입니다.')
  }
  return raw as Record<string, unknown>
}

/** A POST handler for signed-in people: login, limit and body are checked before `handle` runs. */
export function createHandler(
  { verifyToken, rateLimiter }: GuardDeps,
  { name, rateLimit, singleFlight = false, handle }: HandlerOptions
): (req: Request) => Promise<Response> {
  const inFlight = new Set<string>()
  return async (req) => {
    try {
      const { userId, token } = await authenticate(req, verifyToken)
      const key = `${name}:${userId}`
      const waitSeconds = rateLimiter.take(key, rateLimit)
      if (waitSeconds !== null) {
        return NextResponse.json(
          { error: '요청 한도를 초과했습니다. 잠시 후 다시 시도해 주세요.' },
          { status: 429, headers: { 'Retry-After': String(waitSeconds) } }
        )
      }
      if (singleFlight) {
        if (inFlight.has(key)) {
          return NextResponse.json(
            { error: '이미 요청을 처리하고 있어요. 잠시 후 다시 시도해 주세요.' },
            { status: 429 }
          )
        }
        inFlight.add(key)
      }
      try {
        return NextResponse.json({ data: await handle(await readJsonObject(req), token) })
      } finally {
        if (singleFlight) inFlight.delete(key)
      }
    } catch (error: unknown) {
      if (error instanceof PlannerError) {
        return NextResponse.json({ error: error.message }, { status: error.statusCode })
      }
      console.error(`[${name}] Unexpected error:`, error)
      return NextResponse.json({ error: '요청을 처리하는 중 오류가 발생했습니다.' }, { status: 500 })
    }
  }
}
