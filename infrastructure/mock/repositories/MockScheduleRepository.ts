import { NewSchedule, Schedule, ScheduleUpdate } from '@/domain/schedule/entities/Schedule'
import { IScheduleRepository } from '@/domain/schedule/repositories/IScheduleRepository'
import { DateRange, UUID, Result } from '@/domain/shared/types'

export class MockScheduleRepository implements IScheduleRepository {
  private schedules: Schedule[] = []

  async findById(id: UUID): Promise<Result<Schedule>> {
    const schedule = this.schedules.find(s => s.id === id)
    return schedule ? { data: schedule, error: null } : { data: null, error: '일정을 찾을 수 없습니다.' }
  }

  async findByRange(coupleId: UUID, { start, end }: DateRange): Promise<Result<Schedule[]>> {
    const filtered = this.schedules
      .filter(
        s =>
          s.coupleId === coupleId &&
          (s.recurringScheduleId ||
            (new Date(s.startDatetime) < end &&
              (s.recurrenceRule || new Date(s.endDatetime) >= start)))
      )
      .sort((a, b) => a.startDatetime.localeCompare(b.startDatetime))
    return { data: filtered, error: null }
  }

  async search(coupleId: UUID, text: string): Promise<Result<Schedule[]>> {
    const wanted = text.toLowerCase()
    const found = this.schedules.filter(
      s =>
        s.coupleId === coupleId &&
        !s.isCancelled &&
        [s.title, s.description, s.locationData?.name].some(value => value?.toLowerCase().includes(wanted))
    )
    return { data: found, error: null }
  }

  async findExceptions(coupleId: UUID): Promise<Result<Schedule[]>> {
    const found = this.schedules.filter(s => s.coupleId === coupleId && s.recurringScheduleId)
    return { data: found, error: null }
  }

  async create(schedule: NewSchedule): Promise<Result<Schedule>> {
    const newSchedule: Schedule = {
      ...schedule,
      id: crypto.randomUUID() as UUID,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }
    this.schedules.push(newSchedule)
    return { data: newSchedule, error: null }
  }

  async update(id: UUID, changes: ScheduleUpdate): Promise<Result<Schedule>> {
    const index = this.schedules.findIndex(s => s.id === id)
    if (index === -1) return { data: null, error: '일정을 찾을 수 없습니다.' }

    this.schedules[index] = {
      ...this.schedules[index],
      ...changes,
      updatedAt: new Date().toISOString()
    }
    return { data: this.schedules[index], error: null }
  }

  async delete(id: UUID): Promise<Result<void>> {
    const initialLength = this.schedules.length
    this.schedules = this.schedules.filter(s => s.id !== id)
    
    if (this.schedules.length === initialLength) {
      return { data: null, error: '본인이 만든 일정만 삭제할 수 있습니다.' }
    }
    return { data: undefined, error: null }
  }
}
