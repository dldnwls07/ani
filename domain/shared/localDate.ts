// ============================================================
// Local calendar date and clock helpers (Domain layer)
// ============================================================

/** Parses YYYY-MM-DD as local midnight. Returns null for impossible dates such as 2026-02-30. */
export function parseLocalDateString(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(year, month - 1, day, 0, 0, 0, 0)
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return null
  }
  return date
}

export function parseTimeParts(time: string): { hours: number; minutes: number } | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time.trim())
  if (!match) return null
  const hours = Number(match[1])
  const minutes = Number(match[2])
  if (hours > 23 || minutes > 59) return null
  return { hours, minutes }
}

function formatClock(hours: number, minutes: number): string {
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`
}

export function getNextHalfHour(now: Date = new Date()): string {
  return now.getMinutes() < 30
    ? formatClock(now.getHours(), 30)
    : formatClock((now.getHours() + 1) % 24, 0)
}

export function addOneHour(time: string): string {
  const [hours, minutes] = time.split(':').map(Number)
  return formatClock((hours + 1) % 24, minutes)
}

/** Every half hour of the day, 00:00 to 23:30. */
export const HALF_HOUR_OPTIONS: string[] = Array.from({ length: 48 }, (_, i) =>
  formatClock(Math.floor(i / 2), (i % 2) * 30)
)
