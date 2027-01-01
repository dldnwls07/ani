// ============================================================
// ScheduleUseCase - Schedule CRUD use cases (Pure Application layer)
// ============================================================
import { Schedule } from '@/domain/schedule/entities/Schedule'
import { reframeAttendee } from '@/domain/schedule/utils/attendee'
import { expandSchedules } from '@/domain/schedule/utils/recurrence'
import { IScheduleRepository } from '@/domain/schedule/repositories/IScheduleRepository'
import { DateRange, UUID, Result } from '@/domain/shared/types'

export class ScheduleUseCase {
  constructor(private readonly scheduleRepository: IScheduleRepository) {}

  async getSchedules(coupleId: UUID, range: DateRange): Promise<Result<Schedule[]>> {
    const { data, error } = await this.scheduleRepository.findByRange(coupleId, range)
    return { data: data && expandSchedules(data, range), error }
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

  /** The stored series an occurrence belongs to, or the schedule itself. */
  async getSeries(schedule: Schedule): Promise<Result<Schedule>> {
    return this.scheduleRepository.findById(schedule.recurringScheduleId ?? schedule.id)
  }

  /** Changes one occurrence and leaves the rest of its series alone. */
  async updateOccurrence(
    occurrence: Schedule,
    userId: UUID,
    changes: Partial<Schedule>
  ): Promise<Result<Schedule>> {
    if (occurrence.recurringScheduleId) {
      return this.scheduleRepository.update(occurrence.id, changes)
    }
    return this.scheduleRepository.create({
      coupleId: occurrence.coupleId,
      title: occurrence.title,
      description: occurrence.description,
      startDatetime: occurrence.startDatetime,
      endDatetime: occurrence.endDatetime,
      isAllDay: occurrence.isAllDay,
      locationData: occurrence.locationData,
      timeZone: occurrence.timeZone,
      attendee: reframeAttendee(occurrence.attendee, occurrence.creatorId === userId),
      ...changes,
      // An occurrence is as private as its series. The database enforces it as well.
      scheduleType: occurrence.scheduleType,
      creatorId: userId,
      recurringScheduleId: occurrence.id,
      originalDate: occurrence.originalDate,
    })
  }

  /** The row stays behind as cancelled; deleting it would bring the original occurrence back. */
  async cancelOccurrence(occurrence: Schedule, userId: UUID): Promise<Result<Schedule>> {
    return this.updateOccurrence(occurrence, userId, { isCancelled: true })
  }
}
