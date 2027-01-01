// ============================================================
// Schedule domain entity
// ============================================================
import { BaseEntity, UUID } from '@/domain/shared/types'

export type ScheduleType = 'SHARED' | 'PRIVATE' | 'HIDDEN'

export type ScheduleAttendee = 'CREATOR' | 'PARTNER' | 'BOTH'

export interface LocationData {
  name: string
  lat?: number
  lng?: number
}

export interface Schedule extends BaseEntity {
  coupleId: UUID
  creatorId: UUID
  title: string
  description?: string
  /** ISO instants. All-day schedules span local midnights of whoever is looking. */
  startDatetime: string
  endDatetime: string
  isAllDay: boolean
  locationData?: LocationData | null
  scheduleType: ScheduleType
  /** Who it is for, seen from the creator. Null when nobody said. */
  attendee?: ScheduleAttendee | null
  /** RRULE of a series. */
  recurrenceRule?: string | null
  /** IANA zone whose clock a timed series follows. */
  timeZone?: string | null
  /** Set on a stored exception: the series it belongs to. */
  recurringScheduleId?: UUID | null
  /** The day of the series an occurrence stands for, YYYY-MM-DD (RECURRENCE-ID). */
  originalDate?: string | null
  isCancelled?: boolean
}
