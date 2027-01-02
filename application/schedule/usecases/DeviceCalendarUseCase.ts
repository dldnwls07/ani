// ============================================================
// DeviceCalendarUseCase - Copies events between the phone calendar and the couple's calendar
// ============================================================
import { Schedule } from '@/domain/schedule/entities/Schedule'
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
import { type HexColor, normalizeHexColor } from '@/domain/schedule/utils/scheduleColor'
import { IDeviceStorage } from '@/domain/shared/ports/IDeviceStorage'
import { DateRange, Result, UUID } from '@/domain/shared/types'

export interface DeviceCalendarChoice {
  /** Phone calendars whose events the couple sees. */
  readonly importedIds: readonly string[]
  /** Whether the phone gets a calendar with the couple's schedules. */
  readonly isExporting: boolean
  /** Per-calendar custom #RRGGBB colors chosen in our app, overriding the phone's color. */
  readonly calendarColors?: Readonly<Record<string, HexColor>>
}

function sanitizeCalendarColors(
  raw: unknown,
  allowedIds?: ReadonlySet<string>
): Record<string, HexColor> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const clean: Record<string, HexColor> = {}
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    if (allowedIds && !allowedIds.has(id)) continue
    const hex = normalizeHexColor(value)
    if (hex) clean[id] = hex
  }
  return clean
}

export interface DeviceCalendarOptions extends DeviceCalendarChoice {
  readonly calendars: readonly DeviceCalendar[]
}

/** The calendar this app made on the phone. Kept until it is gone, whoever is signed in by then. */
interface OpenExport {
  readonly owner: UUID
  readonly calendarId: string
}

const DONE = { data: undefined, error: null }

export const CALENDAR_ACCESS_DENIED = '설정에서 달력 접근을 허용해야 연결할 수 있어요'
const EXPORT_DELETED = '아이폰에서 우리사이 달력이 지워져 일정 넣기를 껐어요'

const EXPORT_KEY = 'device-calendar-export'
/** Two people can sign in on one phone. */
const choiceKey = (userId: UUID) => `device-calendar:${userId}`

function parse<T>(stored: string | null): Partial<T> {
  try {
    return (JSON.parse(stored ?? '') as Partial<T> | null) ?? {}
  } catch {
    return {}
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

  /** What both copied from their phones, as schedules that can only be read. */
  async getEvents(coupleId: UUID, range: DateRange): Promise<Result<readonly Schedule[]>> {
    const { data, error } = await this.externalEventRepository.findByRange(coupleId, range)
    return error !== null ? { data: null, error } : { data: expandSchedules(data, range), error }
  }

  /** What can be chosen and what is chosen now. Asks for access first. */
  async getOptions(userId: UUID): Promise<Result<DeviceCalendarOptions>> {
    const calendar = this.getCalendar()
    if (!calendar || !(await calendar.requestAccess())) {
      return { data: null, error: CALENDAR_ACCESS_DENIED }
    }
    const [choice, open] = [await this.readChoice(userId), await this.readExport()]
    const calendars = (await calendar.listCalendars()).filter(({ id }) => id !== open?.calendarId)
    const calendarIds = new Set(calendars.map(({ id }) => id))
    return {
      data: {
        calendars,
        importedIds: choice.importedIds.filter((id) => calendarIds.has(id)),
        isExporting: choice.isExporting,
        calendarColors: sanitizeCalendarColors(choice.calendarColors, calendarIds),
      },
      error: null,
    }
  }

  /** Stores the choice and copies right away. Turning something off removes its copies. */
  async choose(userId: UUID, coupleId: UUID, choice: DeviceCalendarChoice): Promise<Result<void>> {
    return this.enqueue(async (calendar) => {
      // Also when nothing was chosen on this phone: copies can be left from before a new install.
      if (choice.importedIds.length === 0) {
        const removed = await this.externalEventRepository.replaceMine(userId, [])
        if (removed.error !== null) return removed
      }
      await this.writeChoice(userId, choice)
      if (!choice.isExporting) await this.closeExport(calendar)
      return this.copy(calendar, userId, coupleId, new Date())
    })
  }

  /** Brings both sides up to date. Does nothing for somebody who connected no calendar. */
  async sync(userId: UUID, coupleId: UUID, now = new Date()): Promise<Result<void>> {
    return this.enqueue((calendar) => this.copy(calendar, userId, coupleId, now))
  }

  /**
   * Nobody is signed in any more: the couple's schedules leave the phone calendar. What cannot be
   * removed now is tried again next time. The choice stays for when the person comes back.
   */
  async clear(): Promise<Result<void>> {
    return this.enqueue(async (calendar) => {
      if ((await this.readExport()) === null) return DONE
      if (!(await calendar.hasAccess())) return { data: null, error: CALENDAR_ACCESS_DENIED }
      await this.closeExport(calendar)
      return DONE
    })
  }

  private async copy(
    calendar: IDeviceCalendar,
    userId: UUID,
    coupleId: UUID,
    now: Date
  ): Promise<Result<void>> {
    const choice = await this.readChoice(userId)
    const isImporting = choice.importedIds.length > 0
    if (!isImporting && !choice.isExporting && (await this.readExport()) === null) return DONE
    if (!(await calendar.hasAccess())) {
      // Taking the access away means no longer showing these events. Giving it back resumes.
      const removed = isImporting ? await this.externalEventRepository.replaceMine(userId, []) : DONE
      return removed.error !== null ? removed : { data: null, error: CALENDAR_ACCESS_DENIED }
    }
    const range = getCopiedRange(now)
    const imported = isImporting
      ? await this.externalEventRepository.replaceMine(
          userId,
          toCopiedEvents(
            await calendar.readEvents(choice.importedIds, range),
            now,
            choice.calendarColors
          )
        )
      : DONE
    const exported = await this.export(calendar, choice, userId, coupleId, range)
    return imported.error !== null ? imported : exported
  }

  private async export(
    calendar: IDeviceCalendar,
    choice: DeviceCalendarChoice,
    userId: UUID,
    coupleId: UUID,
    range: DateRange
  ): Promise<Result<void>> {
    let open = await this.readExport()
    // Left by somebody who signed out while it could not be removed.
    if (open && (open.owner !== userId || !choice.isExporting)) {
      await this.closeExport(calendar)
      open = null
    }
    if (!choice.isExporting) return DONE

    const schedules = await this.scheduleRepository.findByRange(coupleId, range)
    if (schedules.error !== null) return schedules
    if (!open) {
      open = { owner: userId, calendarId: await calendar.openExport(userId) }
      await this.getStorage().setItem(EXPORT_KEY, JSON.stringify(open))
    }
    const stored = await calendar.readExport(open.calendarId)
    if (stored === null) {
      // Somebody who deletes the calendar on the phone does not want it back.
      await this.writeChoice(userId, { ...choice, isExporting: false })
      await this.closeExport(calendar)
      return { data: null, error: EXPORT_DELETED }
    }
    const wanted = toExportedEvents(expandSchedules(schedules.data, range), userId)
    await calendar.changeExport(open.calendarId, planExport(stored, wanted))
    return DONE
  }

  /** Forgets the calendar only once it is gone. */
  private async closeExport(calendar: IDeviceCalendar): Promise<void> {
    const open = await this.readExport()
    if (!open) return
    await calendar.closeExport(open.calendarId)
    await this.getStorage().setItem(EXPORT_KEY, '')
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

  private async readExport(): Promise<OpenExport | null> {
    const { owner, calendarId } = parse<OpenExport>(await this.getStorage().getItem(EXPORT_KEY))
    return owner && calendarId ? { owner, calendarId } : null
  }

  private async readChoice(userId: UUID): Promise<DeviceCalendarChoice> {
    const choice = parse<DeviceCalendarChoice>(
      await this.getStorage().getItem(choiceKey(userId))
    )
    return {
      importedIds: choice.importedIds ?? [],
      isExporting: choice.isExporting ?? false,
      calendarColors: sanitizeCalendarColors(choice.calendarColors),
    }
  }

  private async writeChoice(
    userId: UUID,
    { importedIds, isExporting, calendarColors }: DeviceCalendarChoice
  ): Promise<void> {
    await this.getStorage().setItem(
      choiceKey(userId),
      JSON.stringify({
        importedIds,
        isExporting,
        calendarColors: sanitizeCalendarColors(calendarColors),
      })
    )
  }
}
