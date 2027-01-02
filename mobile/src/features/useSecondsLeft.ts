import { useEffect, useState } from 'react'

const secondsUntil = (until: Date, now: number) =>
  Math.max(0, Math.ceil((until.getTime() - now) / 1000))

/** Counts down to 0. Reads the clock each time, so time spent in the background counts too. */
export function useSecondsLeft(until: Date): number {
  const [now, setNow] = useState(() => Date.now())
  const left = secondsUntil(until, now)
  useEffect(() => {
    if (secondsUntil(until, Date.now()) === 0) return
    const timer = setInterval(() => {
      const next = Date.now()
      setNow(next)
      if (secondsUntil(until, next) === 0) clearInterval(timer)
    }, 1000)
    return () => clearInterval(timer)
  }, [until])
  return left
}
