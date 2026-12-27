import { NextResponse } from 'next/server'
import { checkRateLimit, requireAuthenticatedUser } from '@/infrastructure/api/authGuard'
import {
  BusySlot,
  PlannerError,
  runDatePlannerHarness,
} from '@/infrastructure/ai/datePlannerHarness'

interface IncomingSchedule {
  id?: unknown
  start_datetime?: unknown
  startDatetime?: unknown
  end_datetime?: unknown
  endDatetime?: unknown
  location_data?: { name?: unknown } | null
  locationData?: { name?: unknown } | null
  title?: unknown
}

interface IncomingWishlist {
  id?: unknown
  title?: unknown
  name?: unknown
}

const MAX_SCHEDULES = 50
const MAX_WISHLISTS = 30
const MAX_TEXT_LENGTH = 120
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const RATE_LIMIT = { limit: 5, windowMs: 60_000 }

function isValidCalendarDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return false
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(Date.UTC(year, month - 1, day))
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  )
}

function truncate(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return ''
  return value.trim().slice(0, maxLen)
}

export async function POST(req: Request) {
  const auth = await requireAuthenticatedUser(req)
  if (auth.errorResponse) return auth.errorResponse

  const rate = checkRateLimit(`date-planner:${auth.user.id}`, RATE_LIMIT)
  if (!rate.allowed) return rate.errorResponse

  let body: Record<string, unknown>
  try {
    const raw: unknown = await req.json()
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return NextResponse.json({ error: '잘못된 요청 본문입니다.' }, { status: 400 })
    }
    body = raw as Record<string, unknown>
  } catch {
    return NextResponse.json({ error: 'JSON 본문을 해석할 수 없습니다.' }, { status: 400 })
  }

  const targetDate = typeof body.targetDate === 'string' ? body.targetDate.trim() : ''
  if (!DATE_PATTERN.test(targetDate) || !isValidCalendarDate(targetDate)) {
    return NextResponse.json(
      { error: 'targetDate는 유효한 YYYY-MM-DD 날짜여야 합니다.' },
      { status: 400 }
    )
  }

  if (body.timezoneOffset !== undefined && typeof body.timezoneOffset !== 'number') {
    return NextResponse.json({ error: 'timezoneOffset 값이 올바르지 않습니다.' }, { status: 400 })
  }
  const timezoneOffset = body.timezoneOffset === undefined ? 0 : body.timezoneOffset
  if (!Number.isFinite(timezoneOffset) || timezoneOffset < -840 || timezoneOffset > 840) {
    return NextResponse.json({ error: 'timezoneOffset 값이 올바르지 않습니다.' }, { status: 400 })
  }

  const rawSchedules = body.schedules === undefined ? [] : body.schedules
  const rawWishlists = body.wishlists === undefined ? [] : body.wishlists

  if (!Array.isArray(rawSchedules) || rawSchedules.length > MAX_SCHEDULES) {
    return NextResponse.json(
      { error: `schedules는 최대 ${MAX_SCHEDULES}개 이하의 배열이어야 합니다.` },
      { status: 400 }
    )
  }

  if (!Array.isArray(rawWishlists) || rawWishlists.length > MAX_WISHLISTS) {
    return NextResponse.json(
      { error: `wishlists는 최대 ${MAX_WISHLISTS}개 이하의 배열이어야 합니다.` },
      { status: 400 }
    )
  }

  const busySlots: BusySlot[] = (rawSchedules as IncomingSchedule[])
    .filter((s) => !(typeof s?.id === 'string' && s.id.startsWith('mock-')))
    .map((s) => {
      const startRaw =
        typeof s?.start_datetime === 'string'
          ? s.start_datetime
          : typeof s?.startDatetime === 'string'
            ? s.startDatetime
            : ''
      const endRaw =
        typeof s?.end_datetime === 'string'
          ? s.end_datetime
          : typeof s?.endDatetime === 'string'
            ? s.endDatetime
            : ''
      const startUtc = new Date(startRaw)
      const endUtc = new Date(endRaw)
      if (Number.isNaN(startUtc.getTime()) || Number.isNaN(endUtc.getTime())) {
        return null
      }

      const localStart = new Date(startUtc.getTime() - timezoneOffset * 60_000)
      const localEnd = new Date(endUtc.getTime() - timezoneOffset * 60_000)
      const locationName =
        truncate(s?.location_data?.name, MAX_TEXT_LENGTH) ||
        truncate(s?.locationData?.name, MAX_TEXT_LENGTH)

      return {
        time: `${String(localStart.getUTCHours()).padStart(2, '0')}:${String(localStart.getUTCMinutes()).padStart(2, '0')}`,
        endTime: `${String(localEnd.getUTCHours()).padStart(2, '0')}:${String(localEnd.getUTCMinutes()).padStart(2, '0')}`,
        location: locationName,
        title: truncate(s?.title, MAX_TEXT_LENGTH),
      }
    })
    .filter((slot): slot is BusySlot => slot !== null)

  const wishlistTags = (rawWishlists as IncomingWishlist[])
    .filter((w) => !(typeof w?.id === 'string' && w.id.startsWith('mock-')))
    .map((w) => truncate(w?.title, MAX_TEXT_LENGTH) || truncate(w?.name, MAX_TEXT_LENGTH))
    .filter(Boolean)

  try {
    const result = await runDatePlannerHarness({
      busySlots,
      wishlistTags,
      targetDate,
    })

    return NextResponse.json(result)
  } catch (error: unknown) {
    if (error instanceof PlannerError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode })
    }
    console.error('[DatePlanner API] Unexpected error:', error)
    return NextResponse.json({ error: '데이트 코스 생성 중 오류가 발생했습니다.' }, { status: 500 })
  }
}
