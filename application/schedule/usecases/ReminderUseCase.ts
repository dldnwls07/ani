// ============================================================
// ReminderUseCase - Keeps the alerts on this device in line with the saved reminders
// ============================================================
import { Reminder } from '@/domain/schedule/entities/Reminder'
import { DeviceReminder, IReminderScheduler } from '@/domain/schedule/ports/IReminderScheduler'
import { IReminderRepository } from '@/domain/schedule/repositories/IReminderRepository'
import { IScheduleRepository } from '@/domain/schedule/repositories/IScheduleRepository'
import { expandSchedules } from '@/domain/schedule/utils/recurrence'
import { getReminderRange, planReminders } from '@/domain/schedule/utils/reminders'
import { Result, UUID } from '@/domain/shared/types'

export class ReminderUseCase {
  /** Only the latest run may touch the device, so a slow one cannot bring back old alerts. */
  private latestRun = 0
  private writing: Promise<void> = Promise.resolve()

  constructor(
    private readonly reminderRepository: IReminderRepository,
    private readonly scheduleRepository: IScheduleRepository,
    private readonly getScheduler: () => IReminderScheduler
  ) {}

  async requestPermission(): Promise<Result<boolean>> {
    return { data: await this.getScheduler().requestPermission(), error: null }
  }

  /** Null takes the reminder off. */
  async setReminder(
    userId: UUID,
    scheduleId: UUID,
    minutesBefore: number | null
  ): Promise<Result<void>> {
    return minutesBefore === null
      ? this.reminderRepository.delete(userId, scheduleId)
      : this.reminderRepository.save(userId, { scheduleId, minutesBefore })
  }

  /** Loads the reminders and schedules the nearest ones again. Failing leaves the old alerts. */
  async sync(coupleId: UUID, now = new Date()): Promise<Result<readonly Reminder[]>> {
    const run = ++this.latestRun
    const range = getReminderRange(now)
    const [reminders, schedules] = await Promise.all([
      this.reminderRepository.findMine(),
      this.scheduleRepository.findByRange(coupleId, range),
    ])
    if (reminders.error !== null) return reminders
    if (schedules.error !== null) return schedules
    const planned = planReminders(expandSchedules(schedules.data, range), reminders.data, now)
    await this.replaceAll(run, planned)
    return reminders
  }

  /** The next person on this device must not see alerts of the last one. */
  async clear(): Promise<Result<void>> {
    await this.replaceAll(++this.latestRun, [])
    return { data: undefined, error: null }
  }

  private replaceAll(run: number, reminders: readonly DeviceReminder[]): Promise<void> {
    const write = async () => {
      if (run === this.latestRun) await this.getScheduler().replaceAll(reminders)
    }
    this.writing = this.writing.then(write, write)
    return this.writing
  }
}
