// ============================================================
// Public holidays of Korea (Domain layer). The server publishes them from the data of the Korea
// Astronomy and Space Science Institute. The list here is the same data as of 2027-01-02, for a
// phone that has not reached the server yet.
// ============================================================
import { formatLocalDate, isLocalDateString } from './localDate'

/** Holiday names by local date, by year. A year that is missing is not known. */
export type HolidayYears = Readonly<Record<string, Readonly<Record<string, string>>>>

/** What the server answers with. */
export interface PublishedHolidays {
  readonly years: HolidayYears
  /** False when a year could not be read just now, so it is missing or from before. */
  readonly isComplete: boolean
}

const SUBSTITUTE = '대체공휴일'

const HOLIDAYS: Readonly<Record<string, string>> = {
  '2026-01-01': '신정',
  '2026-02-16': '설날 연휴',
  '2026-02-17': '설날',
  '2026-02-18': '설날 연휴',
  '2026-03-01': '삼일절',
  '2026-03-02': SUBSTITUTE,
  '2026-05-01': '노동절',
  '2026-05-05': '어린이날',
  '2026-05-24': '부처님오신날',
  '2026-05-25': SUBSTITUTE,
  '2026-06-03': '지방선거일',
  '2026-06-06': '현충일',
  '2026-07-17': '제헌절',
  '2026-08-15': '광복절',
  '2026-08-17': SUBSTITUTE,
  '2026-09-24': '추석 연휴',
  '2026-09-25': '추석',
  '2026-09-26': '추석 연휴',
  '2026-10-03': '개천절',
  '2026-10-05': SUBSTITUTE,
  '2026-10-09': '한글날',
  '2026-12-25': '성탄절',

  '2027-01-01': '신정',
  '2027-02-06': '설날 연휴',
  '2027-02-07': '설날',
  '2027-02-08': '설날 연휴',
  '2027-02-09': SUBSTITUTE,
  '2027-03-01': '삼일절',
  '2027-05-01': '노동절',
  '2027-05-03': SUBSTITUTE,
  '2027-05-05': '어린이날',
  '2027-05-13': '부처님오신날',
  '2027-06-06': '현충일',
  '2027-07-17': '제헌절',
  '2027-07-19': SUBSTITUTE,
  '2027-08-15': '광복절',
  '2027-08-16': SUBSTITUTE,
  '2027-09-14': '추석 연휴',
  '2027-09-15': '추석',
  '2027-09-16': '추석 연휴',
  '2027-10-03': '개천절',
  '2027-10-04': SUBSTITUTE,
  '2027-10-09': '한글날',
  '2027-10-11': SUBSTITUTE,
  '2027-12-25': '성탄절',
  '2027-12-27': SUBSTITUTE,

  '2028-01-01': '신정',
  '2028-01-26': '설날 연휴',
  '2028-01-27': '설날',
  '2028-01-28': '설날 연휴',
  '2028-03-01': '삼일절',
  '2028-04-12': '국회의원선거일',
  '2028-05-01': '노동절',
  '2028-05-02': '부처님오신날',
  '2028-05-05': '어린이날',
  '2028-06-06': '현충일',
  '2028-07-17': '제헌절',
  '2028-08-15': '광복절',
  '2028-10-02': '추석 연휴',
  // Chuseok falls on National Foundation Day, which is why the 5th is off as well.
  '2028-10-03': '개천절 · 추석',
  '2028-10-04': '추석 연휴',
  '2028-10-05': SUBSTITUTE,
  '2028-10-09': '한글날',
  '2028-12-25': '성탄절',
}

/** The public holiday on a local day, if it is one. A published year replaces the one in the app. */
export function getHolidayName(day: Date, published: HolidayYears = {}): string | undefined {
  const date = formatLocalDate(day)
  return (published[date.slice(0, 4)] ?? HOLIDAYS)[date]
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** Takes what came from outside and leaves out every year that is not a list of its own days. */
export function parseHolidayYears(raw: unknown): HolidayYears {
  if (!isRecord(raw)) return {}
  const years: Record<string, Record<string, string>> = {}
  for (const [year, days] of Object.entries(raw)) {
    if (!/^\d{4}$/.test(year) || !isRecord(days)) continue
    const entries = Object.entries(days).filter(
      (entry): entry is [string, string] =>
        isLocalDateString(entry[0]) && entry[0].startsWith(year) && typeof entry[1] === 'string' && entry[1] !== ''
    )
    if (entries.length > 0) years[year] = Object.fromEntries(entries)
  }
  return years
}
