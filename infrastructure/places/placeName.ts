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
