// ============================================================
// IScheduleRepository - Schedule domain repository interface
// ============================================================
import { Schedule } from '@/domain/schedule/entities/Schedule'
import { DateRange, UUID, Result } from '@/domain/shared/types'

export interface IScheduleRepository {
  findByCoupleId(coupleId: UUID): Promise<Result<Schedule[]>>
  findById(id: UUID): Promise<Result<Schedule>>
  /**
   * Stored schedules that can matter for the range: those overlapping it, every series that began
   * before its end, and the exceptions of series. `expandSchedules` turns them into occurrences.
   */
  findByRange(coupleId: UUID, range: DateRange): Promise<Result<Schedule[]>>
  create(schedule: Omit<Schedule, 'id' | 'createdAt'>): Promise<Result<Schedule>>
  update(id: UUID, data: Partial<Schedule>): Promise<Result<Schedule>>
  delete(id: UUID): Promise<Result<void>>
}
