import { useState } from 'react'
import { isSameDay, startOfDay } from 'date-fns'
import { useScreenReturn } from './useScreenReturn'

/** The start of today. Tabs stay mounted, so a screen can be left open over midnight. */
export function useToday(): Date {
  const [today, setToday] = useState(() => startOfDay(new Date()))
  useScreenReturn(() => {
    const now = new Date()
    setToday((current) => (isSameDay(current, now) ? current : startOfDay(now)))
  })
  return today
}
