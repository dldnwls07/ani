import { useEffect, useState } from 'react'

const secondsUntil = (until: Date) => Math.max(0, Math.ceil((until.getTime() - Date.now()) / 1000))

/** Counts down to 0. Reads the clock each time, so time spent in the background counts too. */
export function useSecondsLeft(until: Date): number {
  const [left, setLeft] = useState(() => secondsUntil(until))
  useEffect(() => {
    const timer = setInterval(() => {
      const next = secondsUntil(until)
      setLeft(next)
      if (next === 0) clearInterval(timer)
    }, 1000)
    return () => clearInterval(timer)
  }, [until])
  return left
}
