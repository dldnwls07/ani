// IDeviceCalendar - Port for the calendar app of the phone (Dependency Inversion)
import { DateRange } from '@/domain/shared/types'

export interface DeviceCalendar {
  readonly id: string
  readonly title: string
}

/** Instants are ISO strings and ends are exclusive, as in `Schedule`. */
export interface DeviceEvent {
  readonly title: string
  readonly startDatetime: string
  readonly endDatetime: string
  readonly isAllDay: boolean
}

/** An event this app writes into its own calendar on the phone. */
export interface ExportedEvent extends DeviceEvent {
  /** The schedule or occurrence it stands for. */
  readonly key: string
  readonly place: string | null
}

export interface StoredExport extends ExportedEvent {
  readonly eventId: string
}

export interface ExportChanges {
  readonly add: readonly ExportedEvent[]
  readonly removeIds: readonly string[]
}

export interface IDeviceCalendar {
  hasAccess(): Promise<boolean>
  /** Shows the system question at most once. */
  requestAccess(): Promise<boolean>
  listCalendars(): Promise<readonly DeviceCalendar[]>
  /** Leaves out what this app wrote, wherever it is now. */
  readEvents(calendarIds: readonly string[], range: DateRange): Promise<readonly DeviceEvent[]>

  /** Finds the calendar this app made earlier, or makes one. Answers its id. */
  openExport(): Promise<string>
  /** Only what this app wrote. Null when the calendar is gone. */
  readExport(calendarId: string): Promise<readonly StoredExport[] | null>
  changeExport(calendarId: string, changes: ExportChanges): Promise<void>
  /** Removes what this app wrote, and the calendar too unless the person put something in it. */
  closeExport(calendarId: string): Promise<void>
}
