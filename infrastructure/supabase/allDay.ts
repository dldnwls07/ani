import { formatLocalDate, parseLocalDateString } from '@/domain/shared/localDate'

/** The days an all-day row covers, so that it stays on them for a viewer in another time zone. */
export const toDay = (instant: string): string => formatLocalDate(new Date(instant))

/** Midnight where the viewer is. Rows from before all-day dates existed only have the instant. */
export function dayOrInstant(day: string | null, instant: string): string {
  const midnight = day ? parseLocalDateString(day) : null
  return midnight ? midnight.toISOString() : instant
}
