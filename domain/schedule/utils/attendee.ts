// ============================================================
// Who a schedule is for (Domain layer). Stored from the creator's side, shown from the viewer's.
// ============================================================
import { Schedule, ScheduleAttendee } from '@/domain/schedule/entities/Schedule'

export type AttendeeForViewer = 'ME' | 'PARTNER' | 'BOTH'

export const ATTENDEE_FILTERS = ['ALL', 'BOTH', 'ME', 'PARTNER'] as const
export type AttendeeFilter = (typeof ATTENDEE_FILTERS)[number]

export function getAttendeeForViewer(
  { attendee, creatorId }: Pick<Schedule, 'attendee' | 'creatorId'>,
  userId: string | undefined
): AttendeeForViewer | null {
  if (!attendee || attendee === 'BOTH') return attendee ?? null
  // Without knowing who looks, one person cannot be told from the other.
  if (!userId) return null
  return (attendee === 'CREATOR') === (creatorId === userId) ? 'ME' : 'PARTNER'
}

/**
 * Whose colour a schedule gets. Private schedules always belong to their creator even if an older
 * row stored BOTH, and legacy rows without an attendee go to whoever added them.
 */
export function getScheduleOwner(
  schedule: Pick<Schedule, 'attendee' | 'creatorId' | 'scheduleType'>,
  userId: string | undefined
): AttendeeForViewer {
  if (schedule.scheduleType === 'PRIVATE') {
    if (!userId) return 'ME'
    return schedule.creatorId === userId ? 'ME' : 'PARTNER'
  }
  const attendee = getAttendeeForViewer(schedule, userId)
  if (attendee) return attendee
  if (!userId) return 'BOTH'
  return schedule.creatorId === userId ? 'ME' : 'PARTNER'
}

export function matchesAttendeeFilter(
  schedule: Pick<Schedule, 'attendee' | 'creatorId' | 'scheduleType'>,
  filter: AttendeeFilter,
  userId: string | undefined
): boolean {
  if (filter === 'ALL') return true
  return getScheduleOwner(schedule, userId) === filter
}

export function toStoredAttendee(attendee: AttendeeForViewer, isCreator: boolean): ScheduleAttendee {
  if (attendee === 'BOTH') return 'BOTH'
  return (attendee === 'ME') === isCreator ? 'CREATOR' : 'PARTNER'
}

/** The same person, seen from a new creator, when the partner takes over an occurrence. */
export function reframeAttendee(
  attendee: Schedule['attendee'],
  isSameCreator: boolean
): Schedule['attendee'] {
  if (!attendee || attendee === 'BOTH' || isSameCreator) return attendee
  return attendee === 'CREATOR' ? 'PARTNER' : 'CREATOR'
}
