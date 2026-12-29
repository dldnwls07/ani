// ============================================================
// IScheduleRepository - Schedule 도메인 리포지토리 인터페이스
// ============================================================
import { Schedule } from '@/domain/schedule/entities/Schedule'
import { DateRange, UUID, Result } from '@/domain/shared/types'

export interface IScheduleRepository {
  findByCoupleId(coupleId: UUID): Promise<Result<Schedule[]>>
  /** Schedules that overlap the range, including ones that began before it. */
  findByRange(coupleId: UUID, range: DateRange): Promise<Result<Schedule[]>>
  create(schedule: Omit<Schedule, 'id' | 'createdAt'>): Promise<Result<Schedule>>
  update(id: UUID, data: Partial<Schedule>): Promise<Result<Schedule>>
  delete(id: UUID): Promise<Result<void>>
}
