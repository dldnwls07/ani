// ============================================================
// Wall-clock arithmetic in an IANA time zone (Domain layer).
// ============================================================

declare const wallClockBrand: unique symbol

/**
 * A Date whose UTC fields hold the local date and time of a zone, so days and months can be added
 * without daylight-saving jumps. It is not an instant, and the type keeps the two apart.
 */
export type WallClock = Date & { readonly [wallClockBrand]: true }

export function shiftWallClock(wallClock: WallClock, ms: number): WallClock {
  return new Date(wallClock.getTime() + ms) as WallClock
}

export function getDeviceTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
}

const formatters = new Map<string, Intl.DateTimeFormat>()

function getFormatter(timeZone: string): Intl.DateTimeFormat {
  let formatter = formatters.get(timeZone)
  if (!formatter) {
    const options: Intl.DateTimeFormatOptions = {
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
      hourCycle: 'h23',
    }
    try {
      formatter = new Intl.DateTimeFormat('en-US', { ...options, timeZone })
    } catch {
      // A zone this device does not know: its own clock is the closest guess.
      formatter = new Intl.DateTimeFormat('en-US', options)
    }
    formatters.set(timeZone, formatter)
  }
  return formatter
}

export function toWallClock(instant: Date, timeZone: string): WallClock {
  const parts: Record<string, number> = {}
  for (const { type, value } of getFormatter(timeZone).formatToParts(instant)) {
    parts[type] = Number(value)
  }
  return new Date(
    Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day,
      parts.hour % 24,
      parts.minute,
      parts.second,
      instant.getUTCMilliseconds()
    )
  ) as WallClock
}

export function fromWallClock(wallClock: WallClock, timeZone: string): Date {
  const offsetAt = (instant: Date) => toWallClock(instant, timeZone).getTime() - instant.getTime()
  // The offset at the guess can be the one before a clock change, so it is looked up once more.
  const guess = new Date(wallClock.getTime() - offsetAt(wallClock))
  return new Date(wallClock.getTime() - offsetAt(guess))
}
