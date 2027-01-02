// ============================================================
// IScheduleRepository - Schedule domain repository interface
// ============================================================
import { NewSchedule, Schedule, ScheduleUpdate } from '@/domain/schedule/entities/Schedule'
import { DateRange, UUID, Result } from '@/domain/shared/types'

export interface IScheduleRepository {
  findById(id: UUID): Promise<Result<Schedule>>
  /**
   * Stored schedules that can matter for the range: those overlapping it, every series that began
   * before its end, and the exceptions of series. `expandSchedules` turns them into occurrences.
   */
  findByRange(coupleId: UUID, range: DateRange): Promise<Result<readonly Schedule[]>>
  create(schedule: NewSchedule): Promise<Result<Schedule>>
  update(id: UUID, changes: ScheduleUpdate): Promise<Result<Schedule>>
  delete(id: UUID): Promise<Result<void>>
}
