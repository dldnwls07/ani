// ============================================================
// Public holidays from the Korea Astronomy and Space Science Institute (data.go.kr 15012690).
// Temporary holidays are in it, and substitute days once the official gazette has them.
// ============================================================
import type { HolidayYears } from '@/domain/shared/holidays'
import { withTimeout } from '@/infrastructure/http/withTimeout'

const ENDPOINT = 'https://apis.data.go.kr/B090041/openapi/service/SpcdeInfoService/getRestDeInfo'
const TIMEOUT_MS = 5_000
const KEEP_MS = 12 * 60 * 60 * 1000
const KOREA_OFFSET_MS = 9 * 60 * 60 * 1000
/** The years around this one that the calendar is likely to show. */
const YEAR_OFFSETS = [-1, 0, 1, 2]
/** Official names that people do not use. */
const COMMON_NAMES: Readonly<Record<string, string>> = { '1월1일': '신정', 기독탄신일: '성탄절' }

/** Null when no year could be read. */
export type HolidaySource = () => Promise<HolidayYears | null>

const getTag = (xml: string, tag: string) =>
  new RegExp(`<${tag}>([^<]*)</${tag}>`).exec(xml)?.[1].trim() ?? ''

function parseYear(xml: string, year: number): Record<string, string> {
  // A bad key or a used-up quota also comes with status 200.
  if (getTag(xml, 'resultCode') !== '00') throw new Error(`result ${getTag(xml, 'resultCode') || 'unknown'}`)
  const days: Record<string, string> = {}
  for (const [, item] of xml.matchAll(/<item>(.*?)<\/item>/gs)) {
    const date = /^(\d{4})(\d{2})(\d{2})$/.exec(getTag(item, 'locdate'))
    const officialName = getTag(item, 'dateName')
    if (!date || Number(date[1]) !== year || !officialName || getTag(item, 'isHoliday') !== 'Y') continue
    const key = date.slice(1).join('-')
    const name = COMMON_NAMES[officialName] ?? officialName.replace(/^(대체공휴일)\(.*\)$/, '$1')
    days[key] = days[key] ? `${days[key]} · ${name}` : name
  }
  return days
}

async function fetchYear(key: string, year: number): Promise<Record<string, string> | null> {
  try {
    return await withTimeout(TIMEOUT_MS, async (signal) => {
      const query = new URLSearchParams({ ServiceKey: key, solYear: String(year), numOfRows: '100' })
      const res = await fetch(`${ENDPOINT}?${query}`, { cache: 'no-store', signal })
      if (!res.ok) throw new Error(`status ${res.status}`)
      return parseYear(await res.text(), year)
    })
  } catch (error) {
    // Only the message: the request holds the key.
    console.warn(`[Holidays] ${year} failed:`, error instanceof Error ? error.message : 'unknown')
    return null
  }
}

/** Keeps a complete answer for half a day, so that people do not use up the daily quota. */
export function createHolidaySource(now: () => number = Date.now): HolidaySource {
  let kept: { years: HolidayYears; at: number } | null = null
  return async () => {
    if (kept && now() - kept.at < KEEP_MS) return kept.years
    const key = process.env.KASI_SERVICE_KEY?.trim()
    if (!key) {
      console.error('[Holidays] KASI_SERVICE_KEY is not set')
      return null
    }
    const thisYear = new Date(now() + KOREA_OFFSET_MS).getUTCFullYear()
    const answers = await Promise.all(
      YEAR_OFFSETS.map(async (offset) => {
        const year = thisYear + offset
        return { year, days: await fetchYear(key, year) }
      })
    )
    if (answers.every(({ days }) => days === null)) return null
    // A year that is not out yet comes back empty, which does not mean that it has no holidays.
    const years = Object.fromEntries(
      answers.flatMap(({ year, days }) => (days && Object.keys(days).length > 0 ? [[year, days]] : []))
    )
    if (answers.every(({ days }) => days !== null)) kept = { years, at: now() }
    return years
  }
}
