export interface RateLimit {
  readonly limit: number
  readonly windowMs: number
}

export interface RateLimiter {
  /** Counts one request. Null when it may go on, otherwise the seconds to wait. */
  take(key: string, rateLimit: RateLimit): number | null
}

const MAX_BUCKETS = 5000

/** Counts in memory, so each server instance has limits of its own. */
export function createRateLimiter(): RateLimiter {
  const buckets = new Map<string, { count: number; resetAt: number }>()

  const makeRoom = (now: number) => {
    if (buckets.size < MAX_BUCKETS) return
    buckets.forEach(({ resetAt }, key) => {
      if (resetAt <= now) buckets.delete(key)
    })
    const [oldest] = buckets.keys()
    if (buckets.size >= MAX_BUCKETS) buckets.delete(oldest)
  }

  return {
    take(key, { limit, windowMs }) {
      const now = Date.now()
      let bucket = buckets.get(key)
      if (!bucket || bucket.resetAt <= now) {
        if (!bucket) makeRoom(now)
        bucket = { count: 0, resetAt: now + windowMs }
        buckets.set(key, bucket)
      }
      if (bucket.count >= limit) return Math.max(1, Math.ceil((bucket.resetAt - now) / 1000))
      bucket.count += 1
      return null
    },
  }
}
