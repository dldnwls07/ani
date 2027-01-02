import { sanitizeExternalUrl } from '@/domain/shared/url'
import type { Coordinates, Place } from '@/domain/course/entities/DateCourse'
import { isInArea } from '@/infrastructure/places/courseArea'

export interface PlaceResult extends Partial<Coordinates> {
  name: string
  address: string
  roadAddress?: string
  category?: string
  mapUrl?: string
  phone?: string
  source: 'naver' | 'kakao'
  verified: boolean
}

export interface PlaceProviderStatus {
  naverConfigured: boolean
  kakaoConfigured: boolean
  anyConfigured: boolean
}

export interface ProviderSearchOutcome {
  results: PlaceResult[]
  quotaExceeded: boolean
  failed: boolean
}

interface NaverLocalItem {
  title?: string
  address?: string
  roadAddress?: string
  category?: string
  telephone?: string
  mapx?: string
  mapy?: string
}

interface KakaoLocalDocument {
  place_name?: string
  address_name?: string
  road_address_name?: string
  category_name?: string
  place_url?: string
  phone?: string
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

const DEFAULT_FETCH_TIMEOUT_MS = 6000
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

export function getPlaceProviderStatus(): PlaceProviderStatus {
  const naverConfigured = Boolean(
    process.env.NAVER_CLIENT_ID?.trim() && process.env.NAVER_CLIENT_SECRET?.trim()
  )
  const kakaoConfigured = Boolean(process.env.KAKAO_REST_API_KEY?.trim())
  return {
    naverConfigured,
    kakaoConfigured,
    anyConfigured: naverConfigured || kakaoConfigured,
  }
}

export function normalizePlaceName(name: string): string {
  return name
    .replace(/<\/?b>/gi, '')
    .replace(/[^a-zA-Z0-9가-힣ㄱ-ㅎㅏ-ㅣ]/g, '')
    .toLowerCase()
}

/** Words that say what kind of place it is but not which one. */
const GENERIC_NAMES = new Set(
  (
    '카페 식당 맛집 공원 술집 베이커리 레스토랑 갤러리 시장 해수욕장 해변 미술관 박물관 도서관 ' +
    '서점 극장 영화관 전망대 수목원 식물원 동물원 아쿠아리움 백화점 산책로 거리'
  ).split(' ')
)
const ADMIN_SUFFIX = /(특별자치시|특별자치도|특별시|광역시|시|도|군|구|읍|면|동)$/
/** "성수점", "본점". Not 서점 or 백화점, which are kinds of shops. */
const BRANCH = /(?<!서|백화|편의|전문|음식|면세|할인)점$/

const stripAdminSuffix = (word: string) => word.replace(/\d+가$/, '').replace(ADMIN_SUFFIX, '')

/** 서울특별시 성수동2가 → 서울특별시, 서울, 성수동, 성수 */
function getLocationWords(text: string): string[] {
  const words = text.split(/\s+/).map((word) => normalizePlaceName(word).replace(/\d+가$/, ''))
  return [...words, ...words.map(stripAdminSuffix)]
    .filter((word) => word.length >= 2)
    .sort((a, b) => b.length - a.length)
}

/** "어니언 성수점" is 어니언 at 성수. Without a name of its own, the whole name is the core. */
function splitPlaceName(name: string, locations: string[]): { core: string; where: string } {
  const [first, ...rest] = name.trim().split(/\s+/).map(normalizePlaceName).filter(Boolean)
  const withoutBranch = (word: string) => word.replace(/[점관]$/, '')

  let where = ''
  const kept = [first ?? '']
  for (const word of rest) {
    if (BRANCH.test(word) || locations.includes(withoutBranch(word))) where = withoutBranch(word)
    else kept.push(word)
  }
  let core = kept.join('')
  const prefix = locations.find(
    (location) => core.startsWith(location) && core.length - location.length >= 2
  )
  if (prefix) {
    core = core.slice(prefix.length)
    where ||= prefix
  }
  return GENERIC_NAMES.has(core)
    ? { core: normalizePlaceName(name), where: '' }
    : { core, where: stripAdminSuffix(where) }
}

/**
 * Whether a search result is the proposed place. A name that only contains the other is not enough:
 * 도산공원교차로 is not 도산공원, and GS25 경의선책거리점 is not 경의선책거리. Where it is may be
 * missing from one name or said more broadly, but it never contradicts the address.
 */
export function isNameMatch(
  proposed: string,
  found: string,
  foundAddress = '',
  area = ''
): boolean {
  const p = normalizePlaceName(proposed)
  if (!p) return false
  if (p === normalizePlaceName(found)) return true

  const locations = getLocationWords(`${area} ${foundAddress}`)
  const a = splitPlaceName(proposed, locations)
  const b = splitPlaceName(found, locations)
  return a.core === b.core && (!a.where || !b.where || a.where === b.where || foundAddress.includes(a.where))
}

export async function searchNaver(
  placeName: string,
  area?: string,
  timeoutMs = DEFAULT_FETCH_TIMEOUT_MS
): Promise<ProviderSearchOutcome> {
  const clientId = process.env.NAVER_CLIENT_ID?.trim() ?? ''
  const clientSecret = process.env.NAVER_CLIENT_SECRET?.trim() ?? ''
  if (!clientId || !clientSecret) {
    return { results: [], quotaExceeded: false, failed: false }
  }

  const query = area ? `${placeName} ${area}` : placeName
  // `random` is Naver's name for the order of accuracy.
  const url = `${NAVER_LOCAL_SEARCH_URL}?query=${encodeURIComponent(query)}&display=${RESULT_COUNT.naver}&sort=random&format=json`
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  try {
    const res = await fetch(url, {
      headers: {
        'X-NCP-APIGW-API-KEY-ID': clientId,
        'X-NCP-APIGW-API-KEY': clientSecret,
      },
      cache: 'no-store',
      signal: controller.signal,
    })

    if (res.status === 429) {
      return { results: [], quotaExceeded: true, failed: true }
    }
    if (!res.ok) {
      return { results: [], quotaExceeded: false, failed: true }
    }

    const data = (await res.json()) as { items?: NaverLocalItem[] }
    const items = Array.isArray(data.items) ? data.items : []

    return {
      results: items
        .filter((item): item is NaverLocalItem & { title: string } => typeof item.title === 'string')
        .map((item) => {
          const name = parseNaverTitle(item.title)
          return {
            name,
            address: item.address ?? '',
            roadAddress: item.roadAddress ?? '',
            category: item.category ?? '',
            mapUrl: buildNaverMapUrl(name, item.roadAddress || item.address || ''),
            phone: item.telephone ?? '',
            source: 'naver' as const,
            verified: true,
            ...parseCoordinates(item.mapx, item.mapy, 1e7),
          }
        }),
      quotaExceeded: false,
      failed: false,
    }
  } catch {
    return { results: [], quotaExceeded: false, failed: true }
  } finally {
    clearTimeout(timer)
  }
}

export async function searchKakao(
  placeName: string,
  area?: string,
  timeoutMs = DEFAULT_FETCH_TIMEOUT_MS
): Promise<ProviderSearchOutcome> {
  const apiKey = process.env.KAKAO_REST_API_KEY?.trim() ?? ''
  if (!apiKey) {
    return { results: [], quotaExceeded: false, failed: false }
  }

  const query = area ? `${area} ${placeName}` : placeName
  const url = `https://dapi.kakao.com/v2/local/search/keyword.json?query=${encodeURIComponent(query)}&size=${RESULT_COUNT.kakao}`
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  try {
    const res = await fetch(url, {
      headers: { Authorization: `KakaoAK ${apiKey}` },
      cache: 'no-store',
      signal: controller.signal,
    })

    if (res.status === 429) {
      return { results: [], quotaExceeded: true, failed: true }
    }
    if (!res.ok) {
      return { results: [], quotaExceeded: false, failed: true }
    }

    const data = (await res.json()) as { documents?: KakaoLocalDocument[] }
    const docs = Array.isArray(data.documents) ? data.documents : []

    return {
      results: docs
        .filter(
          (doc): doc is KakaoLocalDocument & { place_name: string } =>
            typeof doc.place_name === 'string'
        )
        .map((doc) => ({
          name: doc.place_name.trim(),
          address: doc.address_name ?? '',
          roadAddress: doc.road_address_name ?? '',
          category: doc.category_name ?? '',
          mapUrl: sanitizeExternalUrl(doc.place_url) ?? undefined,
          phone: doc.phone ?? '',
          source: 'kakao' as const,
          verified: true,
          ...parseCoordinates(doc.x, doc.y),
        })),
      quotaExceeded: false,
      failed: false,
    }
  } catch {
    return { results: [], quotaExceeded: false, failed: true }
  } finally {
    clearTimeout(timer)
  }
}

export function deduplicatePlaceResults(
  naverResults: PlaceResult[],
  kakaoResults: PlaceResult[]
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

export interface PlaceCheck {
  matched: PlaceResult | null
  quotaExceeded: boolean
  allProvidersFailed: boolean
}

interface PlaceMatches extends Omit<PlaceCheck, 'matched'> {
  /** Every place with this name, the most likely first. */
  matches: PlaceResult[]
}

export async function verifySinglePlace(
  placeName: string,
  area?: string,
  timeoutMs = DEFAULT_FETCH_TIMEOUT_MS
): Promise<PlaceCheck> {
  const { matches, ...check } = await findPlacesNamed(placeName, area, timeoutMs)
  return { ...check, matched: matches[0] ?? null }
}

export async function findPlacesNamed(
  placeName: string,
  area?: string,
  timeoutMs = DEFAULT_FETCH_TIMEOUT_MS
): Promise<PlaceMatches> {
  const status = getPlaceProviderStatus()
  if (!status.anyConfigured) {
    return { matches: [], quotaExceeded: false, allProvidersFailed: true }
  }

  const [naver, kakao] = await Promise.all([
    status.naverConfigured
      ? searchNaver(placeName, area, timeoutMs)
      : Promise.resolve<ProviderSearchOutcome>({ results: [], quotaExceeded: false, failed: false }),
    status.kakaoConfigured
      ? searchKakao(placeName, area, timeoutMs)
      : Promise.resolve<ProviderSearchOutcome>({ results: [], quotaExceeded: false, failed: false }),
  ])

  const configuredOutcomes = [
    ...(status.naverConfigured ? [naver] : []),
    ...(status.kakaoConfigured ? [kakao] : []),
  ]
  const allProvidersFailed = configuredOutcomes.every((o) => o.failed)
  const quotaExceeded = configuredOutcomes.some((o) => o.quotaExceeded) && allProvidersFailed

  const exactName = normalizePlaceName(placeName)
  // Same names stay apart here: they can be branches in different towns.
  const matches = [...naver.results, ...kakao.results].filter((r) =>
    isNameMatch(placeName, r.name, `${r.address} ${r.roadAddress ?? ''}`, area)
  )
  // The same name exists in other towns, so the area counts before the exact spelling.
  const rank = (r: PlaceResult) =>
    (area && isInArea(r, area) ? 2 : 0) + (normalizePlaceName(r.name) === exactName ? 1 : 0)
  return {
    matches: matches.sort((a, b) => rank(b) - rank(a)),
    quotaExceeded,
    allProvidersFailed,
  }
}
