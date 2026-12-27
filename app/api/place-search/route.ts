import { NextResponse } from 'next/server'
import { checkRateLimit, requireAuthenticatedUser } from '@/infrastructure/api/authGuard'
import {
  deduplicatePlaceResults,
  getPlaceProviderStatus,
  PlaceResult,
  searchKakao,
  searchNaver,
  verifySinglePlace,
} from '@/infrastructure/places/placeValidator'

const MAX_PLACES = 10
const MAX_QUERY_LENGTH = 100
const RATE_LIMIT = { limit: 20, windowMs: 60_000 }

export async function POST(req: Request) {
  const auth = await requireAuthenticatedUser(req)
  if (auth.errorResponse) return auth.errorResponse

  const rate = checkRateLimit(`place-search:${auth.user.id}`, RATE_LIMIT)
  if (!rate.allowed) return rate.errorResponse

  const status = getPlaceProviderStatus()
  if (!status.anyConfigured) {
    return NextResponse.json(
      { error: '장소 검색 API 키가 설정되지 않았습니다.' },
      { status: 503 }
    )
  }

  let places: string[]
  let area: string | undefined

  try {
    const raw: unknown = await req.json()
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return NextResponse.json({ error: '잘못된 요청 본문입니다.' }, { status: 400 })
    }
    const body = raw as { places?: unknown; area?: unknown }
    if (!Array.isArray(body.places) || body.places.length === 0 || body.places.length > MAX_PLACES) {
      return NextResponse.json(
        { error: `places는 1개 이상 ${MAX_PLACES}개 이하의 배열이어야 합니다.` },
        { status: 400 }
      )
    }

    const normalizedPlaces: string[] = []
    const seen = new Set<string>()
    for (const rawPlace of body.places) {
      if (typeof rawPlace !== 'string') {
        return NextResponse.json({ error: '장소명은 문자열이어야 합니다.' }, { status: 400 })
      }
      const trimmed = rawPlace.trim()
      if (!trimmed || trimmed.length > MAX_QUERY_LENGTH) {
        return NextResponse.json(
          { error: `각 장소명은 1~${MAX_QUERY_LENGTH}자여야 합니다.` },
          { status: 400 }
        )
      }
      if (!seen.has(trimmed)) {
        seen.add(trimmed)
        normalizedPlaces.push(trimmed)
      }
    }
    places = normalizedPlaces

    area =
      typeof body.area === 'string' && body.area.trim()
        ? body.area.trim().slice(0, MAX_QUERY_LENGTH)
        : undefined
  } catch {
    return NextResponse.json({ error: 'JSON 본문을 해석할 수 없습니다.' }, { status: 400 })
  }

  try {
    const results: Record<
      string,
      {
        proposed: string
        verified: boolean
        matched?: PlaceResult
        alternatives: PlaceResult[]
      }
    > = Object.create(null)

    let anyQuotaExceeded = false
    let failedCount = 0

    await Promise.all(
      places.map(async (placeName) => {
        const outcome = await verifySinglePlace(placeName, area)
        if (outcome.quotaExceeded) anyQuotaExceeded = true
        if (outcome.allProvidersFailed) failedCount += 1

        results[placeName] = {
          proposed: placeName,
          verified: Boolean(outcome.matched),
          matched: outcome.matched ?? undefined,
          alternatives: outcome.alternatives,
        }
      })
    )

    if (failedCount === places.length) {
      return NextResponse.json(
        { error: anyQuotaExceeded ? '장소 검색 API 한도를 초과했습니다.' : '장소 검색에 실패했습니다.' },
        { status: anyQuotaExceeded ? 429 : 503 }
      )
    }

    const verifiedCount = Object.values(results).filter((r) => r.verified).length
    const total = places.length

    return NextResponse.json({
      results,
      summary: {
        total,
        verified: verifiedCount,
        unverified: total - verifiedCount,
        verificationRate: Math.round((verifiedCount / total) * 100),
      },
    })
  } catch (error: unknown) {
    console.error('[PlaceSearch API] Unexpected error:', error)
    return NextResponse.json({ error: '장소 검색 중 오류가 발생했습니다.' }, { status: 500 })
  }
}

export async function GET(req: Request) {
  const auth = await requireAuthenticatedUser(req)
  if (auth.errorResponse) return auth.errorResponse

  const rate = checkRateLimit(`place-search:${auth.user.id}`, RATE_LIMIT)
  if (!rate.allowed) return rate.errorResponse

  const status = getPlaceProviderStatus()
  if (!status.anyConfigured) {
    return NextResponse.json(
      { error: '장소 검색 API 키가 설정되지 않았습니다.' },
      { status: 503 }
    )
  }

  try {
    const { searchParams } = new URL(req.url)
    const query = searchParams.get('q')?.trim() ?? ''
    const area = searchParams.get('area')?.trim().slice(0, MAX_QUERY_LENGTH) || undefined

    if (!query || query.length > MAX_QUERY_LENGTH) {
      return NextResponse.json(
        { error: `검색어(q)는 1~${MAX_QUERY_LENGTH}자여야 합니다.` },
        { status: 400 }
      )
    }

    const [naverOutcome, kakaoOutcome] = await Promise.all([
      status.naverConfigured ? searchNaver(query, area) : Promise.resolve({ results: [], quotaExceeded: false, failed: false }),
      status.kakaoConfigured ? searchKakao(query, area) : Promise.resolve({ results: [], quotaExceeded: false, failed: false }),
    ])

    const configured = [
      ...(status.naverConfigured ? [naverOutcome] : []),
      ...(status.kakaoConfigured ? [kakaoOutcome] : []),
    ]
    if (configured.every((o) => o.failed)) {
      const quota = configured.some((o) => o.quotaExceeded)
      return NextResponse.json(
        { error: quota ? '장소 검색 API 한도를 초과했습니다.' : '장소 검색에 실패했습니다.' },
        { status: quota ? 429 : 503 }
      )
    }

    const results = deduplicatePlaceResults(naverOutcome.results, kakaoOutcome.results)
    return NextResponse.json({ results, query, area })
  } catch (error: unknown) {
    console.error('[PlaceSearch API] Unexpected error:', error)
    return NextResponse.json({ error: '장소 검색 중 오류가 발생했습니다.' }, { status: 500 })
  }
}
