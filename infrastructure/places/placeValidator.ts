import { isInArea } from '@/infrastructure/places/courseArea'
import { isNameMatch, normalizePlaceName } from '@/infrastructure/places/placeName'
import {
  DEFAULT_FETCH_TIMEOUT_MS,
  PlaceResult,
  searchKakao,
  searchNaver,
} from '@/infrastructure/places/placeSearch'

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
  timeoutMs = DEFAULT_FETCH_TIMEOUT_MS,
  preferredSource?: 'naver' | 'kakao'
): Promise<PlaceCheck> {
  const { matches, ...check } = await findPlacesNamed(placeName, area, timeoutMs, preferredSource)
  return { ...check, matched: matches[0] ?? null }
}

export async function findPlacesNamed(
  placeName: string,
  area?: string,
  timeoutMs = DEFAULT_FETCH_TIMEOUT_MS,
  preferredSource?: 'naver' | 'kakao'
): Promise<PlaceMatches> {
  const answers = await Promise.all([
    searchNaver(placeName, area, timeoutMs),
    searchKakao(placeName, area, timeoutMs),
  ])
  const outcomes = answers.filter((outcome) => outcome !== null)
  const allProvidersFailed = outcomes.every(({ failed }) => failed)
  const quotaExceeded = allProvidersFailed && outcomes.some((outcome) => outcome.quotaExceeded)

  const exactName = normalizePlaceName(placeName)
  // Same names stay apart here: they can be branches in different towns.
  const matches = outcomes
    .flatMap(({ results }) => results)
    .filter((r) => isNameMatch(placeName, r.name, `${r.address} ${r.roadAddress ?? ''}`, area))
  // The requested area counts first; inside it, the preferred map wins over exact spelling.
  const rank = (r: PlaceResult) =>
    (area && isInArea(r, area) ? 4 : 0) +
    (preferredSource && r.source === preferredSource ? 2 : 0) +
    (normalizePlaceName(r.name) === exactName ? 1 : 0)
  return {
    matches: matches.sort((a, b) => rank(b) - rank(a)),
    quotaExceeded,
    allProvidersFailed,
  }
}
