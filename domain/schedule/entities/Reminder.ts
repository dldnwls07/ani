import { UUID } from '@/domain/shared/types'

/** What one person set for themselves. A repeating schedule has one for the whole series. */
export interface Reminder {
  readonly scheduleId: UUID
  /** Counted back from the start, or from 9 in the morning for an all-day schedule. */
  readonly minutesBefore: number
}
