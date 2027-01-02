// ============================================================
// ScheduleUseCase - Schedule CRUD use cases (Pure Application layer)
// ============================================================
import {
  NewSchedule,
  OccurrenceUpdate,
  Schedule,
  ScheduleUpdate,
} from '@/domain/schedule/entities/Schedule'
import { reframeAttendee } from '@/domain/schedule/utils/attendee'
import { expandSchedules, isOccurrence } from '@/domain/schedule/utils/recurrence'
import { ScheduleSearchResult, toSearchResult } from '@/domain/schedule/utils/search'
import { IExternalEventRepository } from '@/domain/schedule/repositories/IExternalEventRepository'
import { IScheduleRepository } from '@/domain/schedule/repositories/IScheduleRepository'
import { DateRange, UUID, Result } from '@/domain/shared/types'

/** Callers can hold wider objects than the type says, so what the series decides is left out here. */
function pickOccurrenceChanges({
  title,
  description,
  locationData,
  attendee,
  color,
  timeZone,
  isCancelled,
  ...rest
}: OccurrenceUpdate): OccurrenceUpdate {
  const times =
    rest.startDatetime === undefined
      ? {}
      : {
          startDatetime: rest.startDatetime,
          endDatetime: rest.endDatetime,
          isAllDay: rest.isAllDay,
        }
  const changes = {
    title,
    description,
    locationData,
    attendee,
    color,
    timeZone,
    isCancelled,
    ...times,
  }
  return Object.fromEntries(
    Object.entries(changes).filter(([, value]) => value !== undefined)
  ) as OccurrenceUpdate
}

export class ScheduleUseCase {
  constructor(
    private readonly scheduleRepository: IScheduleRepository,
    private readonly externalEventRepository: IExternalEventRepository
  ) {}

  /** Everything the couple sees, with what either copied from a phone calendar. */
  async getSchedules(coupleId: UUID, range: DateRange): Promise<Result<readonly Schedule[]>> {
    const [schedules, external] = await Promise.all([
      this.scheduleRepository.findByRange(coupleId, range),
      this.externalEventRepository.findByRange(coupleId, range),
    ])
    if (schedules.error !== null) return schedules
    if (external.error !== null) return external
    return { data: expandSchedules([...schedules.data, ...external.data], range), error: null }
  }

  /** Finds schedules of any time by what is written on them. */
  async searchSchedules(
    coupleId: UUID,
    text: string,
    now = new Date()
  ): Promise<Result<ScheduleSearchResult>> {
    const [matches, exceptions] = await Promise.all([
      this.scheduleRepository.search(coupleId, text),
      this.scheduleRepository.findExceptions(coupleId),
    ])
    if (matches.error !== null) return matches
    if (exceptions.error !== null) return exceptions
    return { data: toSearchResult(matches.data, exceptions.data, now), error: null }
  }

  async createSchedule(schedule: NewSchedule): Promise<Result<Schedule>> {
    return this.scheduleRepository.create(schedule)
  }

  async updateSchedule(id: UUID, changes: ScheduleUpdate): Promise<Result<Schedule>> {
    return this.scheduleRepository.update(id, changes)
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
    changes: OccurrenceUpdate
  ): Promise<Result<Schedule>> {
    if (!isOccurrence(occurrence)) {
      return { data: null, error: '반복 일정의 하루만 따로 바꿀 수 있습니다.' }
    }
    const allowed = pickOccurrenceChanges(changes)
    if (occurrence.recurringScheduleId) {
      return this.scheduleRepository.update(occurrence.id, allowed)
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
      color: occurrence.color,
      attendee: reframeAttendee(occurrence.attendee, occurrence.creatorId === userId),
      ...allowed,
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
