import { NextResponse } from 'next/server'
import { PlannerError } from '@/infrastructure/ai/plannerError'

type JsonBody =
  | { body: Record<string, unknown>; errorResponse: null }
  | { body: null; errorResponse: NextResponse }

export const badRequest = (error: string) => NextResponse.json({ error }, { status: 400 })

export async function readJsonObject(req: Request): Promise<JsonBody> {
  try {
    const raw: unknown = await req.json()
    return raw && typeof raw === 'object' && !Array.isArray(raw)
      ? { body: raw as Record<string, unknown>, errorResponse: null }
      : { body: null, errorResponse: badRequest('잘못된 요청 본문입니다.') }
  } catch {
    return { body: null, errorResponse: badRequest('JSON 본문을 해석할 수 없습니다.') }
  }
}

export function isCalendarDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value)
}

/** Unexpected errors are logged, not shown. */
export function toErrorResponse(error: unknown, label: string): NextResponse {
  if (error instanceof PlannerError) {
    return NextResponse.json({ error: error.message }, { status: error.statusCode })
  }
  console.error(`[${label}] Unexpected error:`, error)
  return NextResponse.json({ error: '요청을 처리하는 중 오류가 발생했습니다.' }, { status: 500 })
}

/** The model is only called when the use could be counted. */
export function throwQuotaUnavailable(error: unknown): never {
  console.error('[CourseQuota] Check failed:', error)
  throw new PlannerError('남은 횟수를 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.', 503)
}
