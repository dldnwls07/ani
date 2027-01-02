// IExternalEventRepository - Events copied from the phone calendars of the couple

import { DeviceEvent } from '../ports/IDeviceCalendar'
import { Schedule } from '../entities/Schedule'
import { DateRange, Result, UUID } from '@/domain/shared/types'

export interface IExternalEventRepository {
  /** As schedules that can only be read. */
  findByRange(coupleId: UUID, range: DateRange): Promise<Result<Schedule[]>>
  /** Everything this person copied before and is not in `events` goes away. */
  replaceMine(userId: UUID, events: readonly DeviceEvent[]): Promise<Result<void>>
}
