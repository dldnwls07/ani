import { UUID } from '@/domain/shared/types'

/** A date the couple saved themselves, such as a birthday. */
export interface Anniversary {
  readonly id: UUID
  readonly coupleId: UUID
  readonly title: string
  /** YYYY-MM-DD, without a time zone: the same calendar day everywhere. */
  readonly date: string
  /** Comes back every year (RFC 5545 RRULE:FREQ=YEARLY). */
  readonly isRecurring: boolean
}
