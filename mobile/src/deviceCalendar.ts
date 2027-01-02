import { addMilliseconds, addMonths, addYears } from 'date-fns'
import {
  createCalendar,
  EntityTypes,
  EventStatus,
  type ExpoCalendar,
  type ExpoCalendarEvent,
  getCalendarPermissions,
  getCalendars,
  getSourcesSync,
  listEvents,
  requestCalendarPermissions,
  SourceType,
} from 'expo-calendar'
import { Platform } from 'react-native'
import type { DeviceEvent, ExportedEvent, IDeviceCalendar } from '@/domain/schedule/ports/IDeviceCalendar'
import { toExclusiveDayEnd } from '@/domain/schedule/utils/deviceCalendar'
import { normalizeHexColor } from '@/domain/schedule/utils/scheduleColor'
import { colors } from './ui/theme'

const EXPORT_TITLE = '우리사이'

/** Marks what this app wrote, so nothing else is ever removed. A tap on it opens the app. */
const MARK = 'couplecalendar:///?schedule='
const isMarked = ({ url }: ExpoCalendarEvent) => url?.startsWith(MARK) ?? false
const toKey = ({ url }: ExpoCalendarEvent) => decodeURIComponent((url ?? '').slice(MARK.length))

/** Every event for 20 years either way, in the spans of four years iOS answers for. */
async function listEveryEvent(calendar: ExpoCalendar): Promise<ExpoCalendarEvent[]> {
  const spans = Array.from({ length: 10 }, (_, index) => (index - 5) * 4)
  const found = await Promise.all(
    spans.map((years) =>
      calendar.listEvents(addYears(new Date(), years), addYears(new Date(), years + 4))
    )
  )
  return found.flat()
}

/**
 * Where a new calendar may go. Some accounts refuse one, and the account of the default calendar can
 * belong to a workplace, so the person's iCloud and the phone itself come first.
 */
function getAccountIds(): (string | undefined)[] {
  const sources = getSourcesSync()
  const iCloud = sources.filter(({ name, type }) => type === SourceType.CALDAV && name === 'iCloud')
  const local = sources.filter(({ type }) => type === SourceType.LOCAL)
  return [...[...iCloud, ...local].map(({ id }) => id), undefined]
}

async function createExport(): Promise<string> {
  let refusal: unknown
  for (const sourceId of getAccountIds()) {
    try {
      const details = { title: EXPORT_TITLE, color: colors.primary, entityType: EntityTypes.EVENT }
      return (await createCalendar({ ...details, sourceId })).id
    } catch (error) {
      refusal = error
    }
  }
  throw refusal
}

/** What this app writes is always within this. iOS answers for four years at most. */
const listOwnEvents = (calendar: ExpoCalendar) =>
  calendar.listEvents(addMonths(new Date(), -23), addMonths(new Date(), 24))

function toDeviceEvent({ title, startDate, endDate, allDay }: ExpoCalendarEvent): DeviceEvent {
  const start = new Date(startDate)
  const end = new Date(endDate)
  return {
    title: title ?? '',
    startDatetime: start.toISOString(),
    endDatetime: (allDay ? toExclusiveDayEnd(start, end) : end).toISOString(),
    isAllDay: allDay,
  }
}

const toDetails = ({ key, title, place, startDatetime, endDatetime, isAllDay }: ExportedEvent) => ({
  title,
  location: place ?? undefined,
  startDate: new Date(startDatetime),
  endDate: isAllDay ? addMilliseconds(new Date(endDatetime), -1) : new Date(endDatetime),
  allDay: isAllDay,
  url: MARK + encodeURIComponent(key),
})

const findCalendar = async (id: string) =>
  (await getCalendars(EntityTypes.EVENT)).find((calendar) => calendar.id === id)

const iosCalendar: IDeviceCalendar = {
  hasAccess: async () => (await getCalendarPermissions()).granted,
  requestAccess: async () => (await requestCalendarPermissions()).granted,

  async listCalendars() {
    const calendars = await getCalendars(EntityTypes.EVENT)
    return calendars.map(({ id, title, color }) => ({
      id,
      title,
      color: normalizeHexColor(color),
    }))
  },

  async readEvents(calendarIds, { start, end }) {
    const calendars = await getCalendars(EntityTypes.EVENT)
    const chosen = calendars.filter(({ id }) => calendarIds.includes(id))
    if (chosen.length === 0) return []
    const colorById = new Map(chosen.map(({ id, color }) => [id, normalizeHexColor(color)]))
    const events = await listEvents(chosen, start, end)
    return events
      .filter((event) => !isMarked(event) && event.status !== EventStatus.CANCELED)
      .map((event) => ({
        ...toDeviceEvent(event),
        calendarId: event.calendarId,
        color: colorById.get(event.calendarId) ?? null,
      }))
  },

  async openExport(owner) {
    // Another phone with the same iCloud account, or this app before it was installed again.
    for (const calendar of await getCalendars(EntityTypes.EVENT)) {
      if (calendar.title !== EXPORT_TITLE || !calendar.allowsModifications) continue
      const isOwn = (event: ExpoCalendarEvent) => isMarked(event) && toKey(event).startsWith(owner)
      if ((await listOwnEvents(calendar)).some(isOwn)) return calendar.id
    }
    return createExport()
  },

  async readExport(calendarId) {
    const calendar = await findCalendar(calendarId)
    if (!calendar) return null
    return (await listOwnEvents(calendar)).filter(isMarked).map((event) => ({
      ...toDeviceEvent(event),
      key: toKey(event),
      place: event.location || null,
      eventId: event.id,
    }))
  },

  async changeExport(calendarId, { add, removeIds }) {
    const calendar = await findCalendar(calendarId)
    if (!calendar) return
    const removed = new Set(removeIds)
    for (const event of await listOwnEvents(calendar)) {
      if (removed.has(event.id) && isMarked(event)) await event.delete()
    }
    for (const event of add) await calendar.createEvent(toDetails(event))
  },

  async closeExport(calendarId) {
    const calendar = await findCalendar(calendarId)
    if (!calendar) return
    const events = await listEveryEvent(calendar)
    if (events.every(isMarked)) {
      await calendar.delete()
      return
    }
    for (const event of events) if (isMarked(event)) await event.delete()
  },
}

// ponytail: only iOS for now. Android stores all-day events in UTC and would need its own mapping.
export const deviceCalendar = Platform.OS === 'ios' ? iosCalendar : null
