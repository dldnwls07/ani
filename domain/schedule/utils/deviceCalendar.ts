// ============================================================
// Phone calendar rules (Domain layer): what is copied in and out, and what has to change for it
// ============================================================
import { addDays, startOfDay } from 'date-fns'
import { Schedule } from '@/domain/schedule/entities/Schedule'
import {
  DeviceEvent,
  ExportChanges,
  ExportedEvent,
  StoredExport,
} from '@/domain/schedule/ports/IDeviceCalendar'
import { getScheduleKey } from '@/domain/schedule/utils/recurrence'
import { type HexColor, normalizeHexColor } from '@/domain/schedule/utils/scheduleColor'
import { DateRange, UUID } from '@/domain/shared/types'

const PAST_DAYS = 30
const COMING_DAYS = 180

/** What the database takes at once. */
const MAX_EVENTS = 2000
const MAX_TITLE_LENGTH = 200

const UNTITLED = '제목 없는 일정'

export function getCopiedRange(now: Date): DateRange {
  const today = startOfDay(now)
  return { start: addDays(today, -PAST_DAYS), end: addDays(today, COMING_DAYS) }
}

/** Phones end an all-day event within its last day. Schedules end at the midnight after it. */
export function toExclusiveDayEnd(start: Date, end: Date): Date {
  const lastInstant = new Date(Math.max(end.getTime() - 1, start.getTime()))
  return startOfDay(addDays(lastInstant, 1))
}

/** What is stored of phone events: the coming ones first, if there are too many. */
export function toCopiedEvents(
  events: readonly DeviceEvent[],
  now: Date,
  calendarColors?: Readonly<Record<string, HexColor>>
): DeviceEvent[] {
  const isOver = ({ endDatetime }: DeviceEvent) => Number(new Date(endDatetime) < now)
  return events
    .map((event) => {
      const override = event.calendarId ? calendarColors?.[event.calendarId] : undefined
      const color = normalizeHexColor(override ?? event.color)
      return {
        // Cutting by code points keeps an emoji whole.
        title: [...event.title.trim()].slice(0, MAX_TITLE_LENGTH).join('') || UNTITLED,
        startDatetime: event.startDatetime,
        endDatetime: event.endDatetime,
        isAllDay: event.isAllDay,
        ...(color && { color }),
      }
    })
    .sort((a, b) => isOver(a) - isOver(b) || Date.parse(a.startDatetime) - Date.parse(b.startDatetime))
    .slice(0, MAX_EVENTS)
}

/** A series becomes one event for each of its days, which is what its changed days need anyway. */
export function toExportedEvents(schedules: readonly Schedule[], owner: UUID): ExportedEvent[] {
  return schedules.map((schedule) => {
    // The calendar shows up on widgets and the locked screen, where the partner can see it too.
    const isSecret = schedule.scheduleType !== 'SHARED'
    return {
      key: `${owner}:${getScheduleKey(schedule)}`,
      title: isSecret ? '일정' : schedule.title,
      place: (!isSecret && schedule.locationData?.name) || null,
      startDatetime: new Date(schedule.startDatetime).toISOString(),
      endDatetime: new Date(schedule.endDatetime).toISOString(),
      isAllDay: schedule.isAllDay,
    }
  })
}

const toComparable = ({ key, title, place, startDatetime, endDatetime, isAllDay }: ExportedEvent) =>
  JSON.stringify([key, title, place, startDatetime, endDatetime, isAllDay])

/** An event that changed is written again instead of edited. */
export function planExport(
  stored: readonly StoredExport[],
  wanted: readonly ExportedEvent[]
): ExportChanges {
  const missing = new Map(wanted.map((event) => [toComparable(event), event]))
  const removeIds: string[] = []
  for (const event of stored) {
    // The second of two equal events finds nothing here and goes away.
    if (!missing.delete(toComparable(event))) removeIds.push(event.eventId)
  }
  return { add: [...missing.values()], removeIds }
}
