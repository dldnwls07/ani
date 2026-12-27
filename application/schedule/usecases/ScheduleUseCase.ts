// ============================================================
// ScheduleUseCase - Schedule CRUD use cases (Pure Application layer)
// ============================================================
import { Schedule } from '@/domain/schedule/entities/Schedule'
import { IScheduleRepository } from '@/domain/schedule/repositories/IScheduleRepository'
import { UUID, Result } from '@/domain/shared/types'

export class ScheduleUseCase {
  constructor(private readonly scheduleRepository: IScheduleRepository) {}

  async getMonthlySchedules(
    coupleId: UUID,
    year: number,
    month: number
  ): Promise<Result<Schedule[]>> {
    return this.scheduleRepository.findByMonth(coupleId, year, month)
  }

  async createSchedule(
    schedule: Omit<Schedule, 'id' | 'createdAt' | 'updatedAt'>
  ): Promise<Result<Schedule>> {
    return this.scheduleRepository.create(schedule)
  }

  async updateSchedule(id: UUID, data: Partial<Schedule>): Promise<Result<Schedule>> {
    return this.scheduleRepository.update(id, data)
  }

  async deleteSchedule(id: UUID): Promise<Result<void>> {
    return this.scheduleRepository.delete(id)
  }
}
