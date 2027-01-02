import { addMilliseconds, addMonths } from 'date-fns'
import {
  createCalendar,
  EntityTypes,
  EventStatus,
  type ExpoCalendar,
  type ExpoCalendarEvent,
  getCalendarPermissions,
  getCalendars,
  listEvents,
  requestCalendarPermissions,
} from 'expo-calendar'
import { Platform } from 'react-native'
import type { DeviceEvent, ExportedEvent, IDeviceCalendar } from '@/domain/schedule/ports/IDeviceCalendar'
import { toExclusiveDayEnd } from '@/domain/schedule/utils/deviceCalendar'
import { colors } from './ui/theme'

const EXPORT_TITLE = '우리사이'

/** Marks what this app wrote, so nothing else is ever removed. A tap on it opens the app. */
const MARK = 'couplecalendar:///?schedule='
const isMarked = ({ url }: ExpoCalendarEvent) => url?.startsWith(MARK) ?? false
const toKey = ({ url }: ExpoCalendarEvent) => decodeURIComponent((url ?? '').slice(MARK.length))

/** iOS answers for four years at most. */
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
    return calendars.map(({ id, title }) => ({ id, title }))
  },

  async readEvents(calendarIds, { start, end }) {
    const calendars = await getCalendars(EntityTypes.EVENT)
    const chosen = calendars.filter(({ id }) => calendarIds.includes(id))
    if (chosen.length === 0) return []
    const events = await listEvents(chosen, start, end)
    return events
      .filter((event) => !isMarked(event) && event.status !== EventStatus.CANCELED)
      .map(toDeviceEvent)
  },

  async openExport(owner) {
    // Another phone with the same iCloud account, or this app before it was installed again.
    for (const calendar of await getCalendars(EntityTypes.EVENT)) {
      if (calendar.title !== EXPORT_TITLE || !calendar.allowsModifications) continue
      const isOwn = (event: ExpoCalendarEvent) => isMarked(event) && toKey(event).startsWith(owner)
      if ((await listOwnEvents(calendar)).some(isOwn)) return calendar.id
    }
    const created = await createCalendar({
      title: EXPORT_TITLE,
      color: colors.primary,
      entityType: EntityTypes.EVENT,
    })
    return created.id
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
    const events = await listOwnEvents(calendar)
    if (events.every(isMarked)) {
      await calendar.delete()
      return
    }
    for (const event of events) if (isMarked(event)) await event.delete()
  },
}

// ponytail: only iOS for now. Android stores all-day events in UTC and would need its own mapping.
export const deviceCalendar = Platform.OS === 'ios' ? iosCalendar : null
