// ============================================================
// Public holidays from the Korea Astronomy and Space Science Institute (data.go.kr 15012690).
// Temporary holidays are in it, and substitute days once the official gazette has them.
// ============================================================
import type { PublishedHolidays } from '@/domain/shared/holidays'
import { withTimeout } from '@/infrastructure/http/withTimeout'

const ENDPOINT = 'https://apis.data.go.kr/B090041/openapi/service/SpcdeInfoService/getRestDeInfo'
const TIMEOUT_MS = 5_000
const KEEP_MS = 12 * 60 * 60 * 1000
const RETRY_MS = 5 * 60 * 1000
const KOREA_OFFSET_MS = 9 * 60 * 60 * 1000
/** The years around this one that the calendar is likely to show. */
const YEAR_OFFSETS = [-1, 0, 1, 2]
/** Official names that people do not use. */
const COMMON_NAMES: Readonly<Record<string, string>> = {
  '1월1일': '신정',
  기독탄신일: '성탄절',
  전국동시지방선거: '지방선거일',
}
/** Three days with one name, of which the middle one is the day itself. */
const THREE_DAY_HOLIDAYS = ['설날', '추석']
const XML_ENTITIES: Readonly<Record<string, string>> = {
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&apos;': "'",
  '&amp;': '&',
}

/** Null when no year could be read. */
export type HolidaySource = () => Promise<PublishedHolidays | null>

const getTag = (xml: string, tag: string) =>
  (new RegExp(`<${tag}>([^<]*)</${tag}>`).exec(xml)?.[1] ?? '')
    .replace(/&(lt|gt|quot|apos|amp);/g, (entity) => XML_ENTITIES[entity])
    .trim()

function toCommonName(name: string, datesOfName: readonly string[], date: string): string {
  if (THREE_DAY_HOLIDAYS.includes(name) && datesOfName.length === 3 && datesOfName[1] !== date) {
    return `${name} 연휴`
  }
  return COMMON_NAMES[name] ?? name.replace(/^(대체공휴일)\(.*\)$/, '$1')
}

function parseYear(xml: string, year: number): Record<string, string> {
  // A bad key or a used-up quota also comes with status 200.
  if (getTag(xml, 'resultCode') !== '00') throw new Error(`result ${getTag(xml, 'resultCode') || 'unknown'}`)
  const holidays = [...xml.matchAll(/<item>(.*?)<\/item>/gs)].flatMap(([, item]) => {
    const date = /^(\d{4})(\d{2})(\d{2})$/.exec(getTag(item, 'locdate'))
    const name = getTag(item, 'dateName')
    const isOwn = date && Number(date[1]) === year && name && getTag(item, 'isHoliday') === 'Y'
    return isOwn ? [{ date: date.slice(1).join('-'), name }] : []
  })
  const days: Record<string, string> = {}
  for (const { date, name: officialName } of holidays) {
    const name = toCommonName(
      officialName,
      holidays.filter((holiday) => holiday.name === officialName).map((holiday) => holiday.date).sort(),
      date
    )
    days[date] = days[date] ? `${days[date]} · ${name}` : name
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

interface YearAnswer {
  /** What was read last. Null when that never worked. */
  readonly days: Record<string, string> | null
  readonly isFresh: boolean
}

/** Remembers every year, and failures for a while, so that people do not use up the daily quota. */
export function createHolidaySource(now: () => number = Date.now): HolidaySource {
  const kept = new Map<number, { answer: Promise<YearAnswer>; until: number }>()

  function loadYear(key: string, year: number): Promise<YearAnswer> {
    const last = kept.get(year)
    if (last && now() < last.until) return last.answer
    const load = async (): Promise<YearAnswer> => {
      const days = await fetchYear(key, year)
      entry.until = now() + (days ? KEEP_MS : RETRY_MS)
      return days ? { days, isFresh: true } : { days: (await last?.answer)?.days ?? null, isFresh: false }
    }
    // Kept before it is answered, so that everybody who asks meanwhile shares the request.
    const entry = { answer: Promise.resolve<YearAnswer>({ days: null, isFresh: false }), until: Infinity }
    kept.set(year, entry)
    entry.answer = load()
    return entry.answer
  }

  return async () => {
    const key = process.env.KASI_SERVICE_KEY?.trim()
    if (!key) {
      console.error('[Holidays] KASI_SERVICE_KEY is not set')
      return null
    }
    const thisYear = new Date(now() + KOREA_OFFSET_MS).getUTCFullYear()
    const answers = await Promise.all(
      YEAR_OFFSETS.map(async (offset) => ({
        year: thisYear + offset,
        ...(await loadYear(key, thisYear + offset)),
      }))
    )
    if (answers.every(({ days }) => days === null)) return null
    // A year that is not out yet comes back empty, which does not mean that it has no holidays.
    const years = Object.fromEntries(
      answers.flatMap(({ year, days }) => (days && Object.keys(days).length > 0 ? [[year, days]] : []))
    )
    return { years, isComplete: answers.every(({ isFresh }) => isFresh) }
  }
}
