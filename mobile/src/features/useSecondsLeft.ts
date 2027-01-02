import { useEffect, useState } from 'react'
import { AppState } from 'react-native'

const secondsUntil = (until: Date, now: number) =>
  Math.max(0, Math.ceil((until.getTime() - now) / 1000))

/** Counts down to 0. Reads the clock each time, so time spent in the background counts too. */
export function useSecondsLeft(until: Date): number {
  const [now, setNow] = useState(() => Date.now())
  const left = secondsUntil(until, now)
  const isDone = left === 0

  useEffect(() => {
    if (isDone) return
    if (secondsUntil(until, Date.now()) === 0) {
      const immediate = setTimeout(() => setNow(Date.now()), 0)
      return () => clearTimeout(immediate)
    }
    const sync = () => {
      const next = Date.now()
      setNow(next)
      return secondsUntil(until, next) === 0
    }
    const timer = setInterval(() => {
      if (sync()) clearInterval(timer)
    }, 1000)
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active' && sync()) clearInterval(timer)
    })
    return () => {
      clearInterval(timer)
      subscription.remove()
    }
  }, [until, isDone])

  return left
}
