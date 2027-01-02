import { shiftWallClock, toWallClock } from '@/domain/shared/timeZone'

const DAY_MS = 24 * 60 * 60 * 1000

/** The database counts course quotas by calendar day in Korean time, wherever the caller is. */
export function getQuotaDay(offsetDays = 0, now = new Date()): string {
  const kst = toWallClock(now, 'Asia/Seoul')
  return shiftWallClock(kst, offsetDays * DAY_MS).toISOString().slice(0, 10)
}
