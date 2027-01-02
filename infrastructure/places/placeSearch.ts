import { sanitizeExternalUrl } from '@/domain/shared/url'
import type { Coordinates, Place } from '@/domain/course/entities/DateCourse'
import { withTimeout } from '@/infrastructure/http/withTimeout'
import { normalizePlaceName } from '@/infrastructure/places/placeName'

/** A place as a map service returned it. Whether it is the one somebody meant is not known yet. */
export interface PlaceResult extends Readonly<Partial<Coordinates>> {
  readonly name: string
  readonly address: string
  readonly roadAddress?: string
  readonly category?: string
  readonly mapUrl?: string
  readonly source: 'naver' | 'kakao'
}

export interface ProviderSearchOutcome {
  readonly results: readonly PlaceResult[]
  readonly quotaExceeded: boolean
  readonly failed: boolean
}

interface NaverLocalItem {
  title?: string
  address?: string
  roadAddress?: string
  category?: string
  mapx?: string
  mapy?: string
}

interface KakaoLocalDocument {
  place_name?: string
  address_name?: string
  road_address_name?: string
  category_name?: string
  place_url?: string
  x?: string
  y?: string
}

/** Nothing when the service left them out, so a place is never drawn at 0, 0. */
function parseCoordinates(lng: unknown, lat: unknown, scale = 1): Partial<Coordinates> {
  const result = { lat: Number(lat) / scale, lng: Number(lng) / scale }
  const isInKorea = result.lat > 32 && result.lat < 39.5 && result.lng > 124 && result.lng < 132.5
  return isInKorea ? result : {}
}

export function toPlace({ name, address, roadAddress, mapUrl, source, lat, lng }: PlaceResult): Place {
  return { name, address: roadAddress || address, mapUrl, source, lat, lng }
}

export const DEFAULT_FETCH_TIMEOUT_MS = 6000
/** Five is the most Naver gives. */
const RESULT_COUNT = { naver: 5, kakao: 10 }
const NAVER_LOCAL_SEARCH_URL = 'https://naverapihub.apigw.ntruss.com/search/v1/local'

const NAVER_MAP_SEARCH_URL = 'https://map.naver.com/p/search'

/** Naver returns titles as HTML: matches wrapped in <b>, special characters as entities. */
function parseNaverTitle(title: string): string {
  return title
    .replace(/<\/?b>/gi, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&amp;/g, '&')
    .trim()
}

/**
 * Naver's `link` field is the business's own website, and the API returns no place ID,
 * so the map link is a Naver Map search for the verified name within its district.
 */
function buildNaverMapUrl(name: string, address: string): string {
  const district = address.trim().split(/\s+/).slice(0, 2).join(' ')
  return `${NAVER_MAP_SEARCH_URL}/${encodeURIComponent(`${district} ${name}`.trim())}`
}

const getNaverKeys = () => {
  const id = process.env.NAVER_CLIENT_ID?.trim()
  const secret = process.env.NAVER_CLIENT_SECRET?.trim()
  return id && secret ? { id, secret } : null
}
const getKakaoKey = () => process.env.KAKAO_REST_API_KEY?.trim() || null

export const isPlaceSearchConfigured = () => Boolean(getNaverKeys() || getKakaoKey())

interface ProviderRequest {
  source: PlaceResult['source']
  url: string
  headers: Record<string, string>
  timeoutMs: number
  parse: (data: unknown) => PlaceResult[]
}

/** Logs failures: while the other service answers, nobody else would notice them. */
async function requestPlaces(request: ProviderRequest): Promise<ProviderSearchOutcome> {
  const { source, url, headers, timeoutMs, parse } = request
  const fail = (reason: unknown, quotaExceeded = false): ProviderSearchOutcome => {
    console.warn(`[PlaceSearch] ${source} failed:`, reason)
    return { results: [], quotaExceeded, failed: true }
  }
  try {
    return await withTimeout(timeoutMs, async (signal) => {
      const res = await fetch(url, { headers, cache: 'no-store', signal })
      if (!res.ok) return fail(res.status, res.status === 429)
      return { results: parse(await res.json()), quotaExceeded: false, failed: false }
    })
  } catch (error: unknown) {
    return fail(error instanceof Error ? error.name : error)
  }
}

/** Null when the service is not set up: it found nothing, but it did not fail either. */
export async function searchNaver(
  placeName: string,
  area?: string,
  timeoutMs = DEFAULT_FETCH_TIMEOUT_MS
): Promise<ProviderSearchOutcome | null> {
  const keys = getNaverKeys()
  if (!keys) return null

  const query = area ? `${placeName} ${area}` : placeName
  return requestPlaces({
    source: 'naver',
    // `random` is Naver's name for the order of accuracy.
    url: `${NAVER_LOCAL_SEARCH_URL}?query=${encodeURIComponent(query)}&display=${RESULT_COUNT.naver}&sort=random&format=json`,
    headers: { 'X-NCP-APIGW-API-KEY-ID': keys.id, 'X-NCP-APIGW-API-KEY': keys.secret },
    timeoutMs,
    parse(data) {
      const { items } = (data ?? {}) as { items?: NaverLocalItem[] }
      return (Array.isArray(items) ? items : []).flatMap((item) => {
        if (typeof item.title !== 'string') return []
        const name = parseNaverTitle(item.title)
        return {
          name,
          address: item.address ?? '',
          roadAddress: item.roadAddress ?? '',
          category: item.category ?? '',
          mapUrl: buildNaverMapUrl(name, item.roadAddress || item.address || ''),
          source: 'naver' as const,
          ...parseCoordinates(item.mapx, item.mapy, 1e7),
        }
      })
    },
  })
}

/** Null when the service is not set up. */
export async function searchKakao(
  placeName: string,
  area?: string,
  timeoutMs = DEFAULT_FETCH_TIMEOUT_MS
): Promise<ProviderSearchOutcome | null> {
  const key = getKakaoKey()
  if (!key) return null

  const query = area ? `${area} ${placeName}` : placeName
  return requestPlaces({
    source: 'kakao',
    url: `https://dapi.kakao.com/v2/local/search/keyword.json?query=${encodeURIComponent(query)}&size=${RESULT_COUNT.kakao}`,
    headers: { Authorization: `KakaoAK ${key}` },
    timeoutMs,
    parse(data) {
      const { documents } = (data ?? {}) as { documents?: KakaoLocalDocument[] }
      return (Array.isArray(documents) ? documents : []).flatMap((doc) =>
        typeof doc.place_name === 'string'
          ? {
              name: doc.place_name.trim(),
              address: doc.address_name ?? '',
              roadAddress: doc.road_address_name ?? '',
              category: doc.category_name ?? '',
              mapUrl: sanitizeExternalUrl(doc.place_url) ?? undefined,
              source: 'kakao' as const,
              ...parseCoordinates(doc.x, doc.y),
            }
          : []
      )
    },
  })
}

export function deduplicatePlaceResults(
  naverResults: readonly PlaceResult[],
  kakaoResults: readonly PlaceResult[]
): PlaceResult[] {
  const merged: PlaceResult[] = [...naverResults]
  for (const kakaoItem of kakaoResults) {
    const normalized = normalizePlaceName(kakaoItem.name)
    const isDuplicate = merged.some((n) => normalizePlaceName(n.name) === normalized)
    if (!isDuplicate) {
      merged.push(kakaoItem)
    }
  }
  return merged
}
