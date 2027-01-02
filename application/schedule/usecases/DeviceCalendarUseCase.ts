// ============================================================
// DeviceCalendarUseCase - Copies events between the phone calendar and the couple's calendar
// ============================================================
import { DeviceCalendar, IDeviceCalendar } from '@/domain/schedule/ports/IDeviceCalendar'
import { IExternalEventRepository } from '@/domain/schedule/repositories/IExternalEventRepository'
import { IScheduleRepository } from '@/domain/schedule/repositories/IScheduleRepository'
import {
  getCopiedRange,
  planExport,
  toCopiedEvents,
  toExportedEvents,
} from '@/domain/schedule/utils/deviceCalendar'
import { expandSchedules } from '@/domain/schedule/utils/recurrence'
import { IDeviceStorage } from '@/domain/shared/ports/IDeviceStorage'
import { Result, UUID } from '@/domain/shared/types'

export interface DeviceCalendarChoice {
  /** Phone calendars whose events the couple sees. */
  readonly importedIds: readonly string[]
  /** Whether the phone gets a calendar with the couple's schedules. */
  readonly isExporting: boolean
}

export interface DeviceCalendarOptions extends DeviceCalendarChoice {
  readonly calendars: readonly DeviceCalendar[]
}

interface StoredSettings {
  readonly importedIds: readonly string[]
  readonly exportId: string | null
}

const NOTHING: StoredSettings = { importedIds: [], exportId: null }
const DONE = { data: undefined, error: null }

export const CALENDAR_ACCESS_DENIED = '설정에서 달력 접근을 허용해야 연결할 수 있어요'

function parseSettings(stored: string | null): StoredSettings {
  try {
    const { importedIds, exportId } = JSON.parse(stored ?? '') as Partial<StoredSettings>
    return {
      importedIds: Array.isArray(importedIds)
        ? importedIds.filter((id) => typeof id === 'string')
        : [],
      exportId: typeof exportId === 'string' ? exportId : null,
    }
  } catch {
    return NOTHING
  }
}

export class DeviceCalendarUseCase {
  /** One at a time: two runs side by side would both add what is missing. */
  private running: Promise<unknown> = Promise.resolve()

  constructor(
    /** Null where the app has no access to a phone calendar. */
    private readonly getCalendar: () => IDeviceCalendar | null,
    private readonly getStorage: () => IDeviceStorage,
    private readonly scheduleRepository: IScheduleRepository,
    private readonly externalEventRepository: IExternalEventRepository
  ) {}

  isAvailable(): boolean {
    return this.getCalendar() !== null
  }

  /** What can be chosen and what is chosen now. Asks for access first. */
  async getOptions(userId: UUID): Promise<Result<DeviceCalendarOptions>> {
    const calendar = this.getCalendar()
    if (!calendar || !(await calendar.requestAccess())) {
      return { data: null, error: CALENDAR_ACCESS_DENIED }
    }
    const { importedIds, exportId } = await this.readSettings(userId)
    const calendars = (await calendar.listCalendars()).filter(({ id }) => id !== exportId)
    return {
      data: {
        calendars,
        importedIds: importedIds.filter((id) => calendars.some((one) => one.id === id)),
        isExporting: exportId !== null,
      },
      error: null,
    }
  }

  /** Stores the choice and copies right away. Turning something off removes its copies. */
  async choose(userId: UUID, coupleId: UUID, choice: DeviceCalendarChoice): Promise<Result<void>> {
    return this.enqueue(async (calendar) => {
      const before = await this.readSettings(userId)
      // Also when nothing was chosen on this phone: copies can be left from before a new install.
      if (choice.importedIds.length === 0) {
        const removed = await this.externalEventRepository.replaceMine(userId, [])
        if (removed.error !== null) return removed
      }
      let { exportId } = before
      if (choice.isExporting) exportId ??= await calendar.openExport(userId)
      else if (exportId !== null) {
        await calendar.closeExport(exportId)
        exportId = null
      }
      await this.writeSettings(userId, { importedIds: choice.importedIds, exportId })
      return this.copy(calendar, userId, coupleId, new Date())
    })
  }

  /** Brings both sides up to date. Does nothing for somebody who connected no calendar. */
  async sync(userId: UUID, coupleId: UUID, now = new Date()): Promise<Result<void>> {
    return this.enqueue((calendar) => this.copy(calendar, userId, coupleId, now))
  }

  /** Somebody signed out: the couple's schedules leave the phone calendar. */
  async clear(userId: UUID): Promise<Result<void>> {
    return this.enqueue(async (calendar) => {
      const settings = await this.readSettings(userId)
      if (settings.exportId === null || !(await calendar.hasAccess())) return DONE
      await calendar.closeExport(settings.exportId)
      await this.writeSettings(userId, { ...settings, exportId: null })
      return DONE
    })
  }

  private async copy(
    calendar: IDeviceCalendar,
    userId: UUID,
    coupleId: UUID,
    now: Date
  ): Promise<Result<void>> {
    const settings = await this.readSettings(userId)
    if (settings.importedIds.length === 0 && settings.exportId === null) return DONE
    if (!(await calendar.hasAccess())) {
      // Taking the access away means no longer showing these events. Giving it back resumes.
      const removed = await this.externalEventRepository.replaceMine(userId, [])
      return removed.error !== null ? removed : { data: null, error: CALENDAR_ACCESS_DENIED }
    }

    const range = getCopiedRange(now)
    if (settings.importedIds.length > 0) {
      const events = await calendar.readEvents(settings.importedIds, range)
      const copied = await this.externalEventRepository.replaceMine(
        userId,
        toCopiedEvents(events, now)
      )
      if (copied.error !== null) return copied
    }
    if (settings.exportId === null) return DONE

    const schedules = await this.scheduleRepository.findByRange(coupleId, range)
    if (schedules.error !== null) return schedules
    const stored = await calendar.readExport(settings.exportId)
    if (stored === null) {
      // Somebody who deletes the calendar on the phone does not want it back.
      await this.writeSettings(userId, { ...settings, exportId: null })
      return DONE
    }
    const wanted = toExportedEvents(expandSchedules(schedules.data, range), userId)
    await calendar.changeExport(settings.exportId, planExport(stored, wanted))
    return DONE
  }

  private enqueue(
    task: (calendar: IDeviceCalendar) => Promise<Result<void>>
  ): Promise<Result<void>> {
    const run = async () => {
      const calendar = this.getCalendar()
      return calendar ? task(calendar) : DONE
    }
    const result = this.running.then(run, run)
    this.running = result
    return result
  }

  private async readSettings(userId: UUID): Promise<StoredSettings> {
    return parseSettings(await this.getStorage().getItem(settingsKey(userId)))
  }

  private async writeSettings(userId: UUID, settings: StoredSettings): Promise<void> {
    await this.getStorage().setItem(settingsKey(userId), JSON.stringify(settings))
  }
}

/** Two people can sign in on one phone. */
const settingsKey = (userId: UUID) => `device-calendar:${userId}`
