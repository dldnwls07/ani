import { UUID } from '@/domain/shared/types'

/** A date the couple saved themselves, such as a birthday. */
export interface Anniversary {
  id: UUID
  coupleId: UUID
  title: string
  /** YYYY-MM-DD, without a time zone: the same calendar day everywhere. */
  date: string
  /** Comes back every year (RFC 5545 RRULE:FREQ=YEARLY). */
  isRecurring: boolean
}
