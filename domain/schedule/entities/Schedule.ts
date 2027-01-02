// ============================================================
// Schedule domain entity
// ============================================================
import {
  PRESET_SCHEDULE_COLORS,
  type PresetScheduleColor,
  type ScheduleColor,
} from '@/domain/schedule/utils/scheduleColor'
import { BaseEntity, UUID } from '@/domain/shared/types'

export type ScheduleType = 'SHARED' | 'PRIVATE' | 'HIDDEN'

export type ScheduleAttendee = 'CREATOR' | 'PARTNER' | 'BOTH'

export const SCHEDULE_COLORS = PRESET_SCHEDULE_COLORS

export type { PresetScheduleColor, ScheduleColor }

export interface LocationData {
  readonly name: string
  readonly lat?: number
  readonly lng?: number
}

export interface Schedule extends BaseEntity {
  readonly coupleId: UUID
  readonly creatorId: UUID
  readonly title: string
  readonly description?: string
  /** ISO instants. All-day schedules span local midnights of whoever is looking. */
  readonly startDatetime: string
  readonly endDatetime: string
  readonly isAllDay: boolean
  readonly locationData?: LocationData | null
  readonly scheduleType: ScheduleType
  /** Who it is for, seen from the creator. Null when nobody said. */
  readonly attendee?: ScheduleAttendee | null
  /** A mark the couple gives a meaning to. It does not say whose schedule it is. */
  readonly color?: ScheduleColor | null
  /** RRULE of a series. */
  readonly recurrenceRule?: string | null
  /** IANA zone whose clock a timed series follows. */
  readonly timeZone?: string | null
  /** Set on a stored exception: the series it belongs to. */
  readonly recurringScheduleId?: UUID | null
  /** The day of the series an occurrence stands for, YYYY-MM-DD (RECURRENCE-ID). */
  readonly originalDate?: string | null
  readonly isCancelled?: boolean
  /** Copied from the phone calendar of whoever `creatorId` is. Nobody can change it here. */
  readonly isExternal?: boolean
}

export type NewSchedule = Omit<Schedule, 'id' | 'createdAt' | 'updatedAt'>

type ScheduleTimes = Pick<Schedule, 'startDatetime' | 'endDatetime' | 'isAllDay'>

/** Times and the all-day flag only change together: the stored days are derived from all three. */
type NewTimes = ScheduleTimes | { [Key in keyof ScheduleTimes]?: never }

/** What may change on one occurrence. Its couple, privacy and day belong to the series. */
export type OccurrenceUpdate = NewTimes &
  Partial<
    Pick<
      Schedule,
      'title' | 'description' | 'locationData' | 'attendee' | 'color' | 'timeZone' | 'isCancelled'
    >
  >

export type ScheduleUpdate = OccurrenceUpdate &
  Partial<Pick<Schedule, 'scheduleType' | 'recurrenceRule'>>
