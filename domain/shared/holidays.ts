// ============================================================
// Public holidays of Korea (Domain layer), from the almanac data of the Korea Astronomy and Space
// Science Institute (astro.kasi.re.kr). 2026 also has the two days that became holidays that year.
// The official almanac of 2028 comes out in mid-2027, so 2028 has to be compared with it then.
// A temporary holiday is added here by hand.
// ============================================================
import { formatLocalDate } from './localDate'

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
  '2028-04-12': '국회의원 선거일',
  '2028-05-01': '노동절',
  '2028-05-02': '부처님오신날',
  '2028-05-05': '어린이날',
  '2028-06-06': '현충일',
  '2028-07-17': '제헌절',
  '2028-08-15': '광복절',
  '2028-10-02': '추석 연휴',
  // Chuseok falls on National Foundation Day, which is why the 5th is off as well.
  '2028-10-03': '추석',
  '2028-10-04': '추석 연휴',
  '2028-10-05': SUBSTITUTE,
  '2028-10-09': '한글날',
  '2028-12-25': '성탄절',
}

/** The public holiday on a local day, if it is one. */
export function getHolidayName(day: Date): string | undefined {
  return HOLIDAYS[formatLocalDate(day)]
}
