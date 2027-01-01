import { sanitizeExternalUrl } from '@/domain/shared/url'

export interface PlaceResult {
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
}

interface KakaoLocalDocument {
  place_name?: string
  address_name?: string
  road_address_name?: string
  category_name?: string
  place_url?: string
  phone?: string
}

const DEFAULT_FETCH_TIMEOUT_MS = 6000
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

export function isNameMatch(proposed: string, found: string): boolean {
  const p = normalizePlaceName(proposed)
  const f = normalizePlaceName(found)
  if (!p || !f) return false
  if (p === f) return true
  if (p.length >= 2 && f.includes(p)) return true
  if (f.length >= Math.max(2, Math.floor(p.length * 0.5)) && p.includes(f)) return true

  const prefixLen = Math.floor(p.length * 0.7)
  if (p.length >= 4 && prefixLen >= 3 && f.includes(p.slice(0, prefixLen))) {
    return true
  }
  return false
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
  const url = `${NAVER_LOCAL_SEARCH_URL}?query=${encodeURIComponent(query)}&display=3&sort=comment&format=json`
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
  const url = `https://dapi.kakao.com/v2/local/search/keyword.json?query=${encodeURIComponent(query)}&size=3`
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
  return merged.slice(0, 5)
}

export async function verifySinglePlace(
  placeName: string,
  area?: string,
  timeoutMs = DEFAULT_FETCH_TIMEOUT_MS
): Promise<{
  matched: PlaceResult | null
  alternatives: PlaceResult[]
  quotaExceeded: boolean
  allProvidersFailed: boolean
}> {
  const status = getPlaceProviderStatus()
  if (!status.anyConfigured) {
    return { matched: null, alternatives: [], quotaExceeded: false, allProvidersFailed: true }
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

  const allResults = deduplicatePlaceResults(naver.results, kakao.results)
  const matched = allResults.find((r) => isNameMatch(placeName, r.name)) ?? null
  const alternatives = allResults.filter((r) => r !== matched).slice(0, 2)

  return { matched, alternatives, quotaExceeded, allProvidersFailed }
}
