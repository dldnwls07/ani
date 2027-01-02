import { Schedule } from '@/domain/schedule/entities/Schedule'
import { DeviceEvent } from '@/domain/schedule/ports/IDeviceCalendar'
import { IExternalEventRepository } from '@/domain/schedule/repositories/IExternalEventRepository'
import { DateRange, Result, UUID } from '@/domain/shared/types'

export class MockExternalEventRepository implements IExternalEventRepository {
  constructor(public events: readonly DeviceEvent[] = []) {}

  async findByRange(coupleId: UUID, { start, end }: DateRange): Promise<Result<Schedule[]>> {
    const schedules = this.events
      .filter((e) => new Date(e.startDatetime) < end && new Date(e.endDatetime) > start)
      .map((event, index) => ({
        ...event,
        id: `external-${index}`,
        coupleId,
        creatorId: 'me',
        scheduleType: 'SHARED' as const,
        attendee: 'CREATOR' as const,
        color: event.color ?? null,
        isExternal: true,
        createdAt: event.startDatetime,
      }))
    return { data: schedules, error: null }
  }

  async replaceMine(_userId: UUID, events: readonly DeviceEvent[]): Promise<Result<void>> {
    this.events = events
    return { data: undefined, error: null }
  }
}
