// IReminderRepository - Reminders of the signed-in person

import { Reminder } from '../entities/Reminder'
import { Result, UUID } from '@/domain/shared/types'

export interface IReminderRepository {
  findMine(): Promise<Result<Reminder[]>>
  save(userId: UUID, reminder: Reminder): Promise<Result<void>>
  delete(userId: UUID, scheduleId: UUID): Promise<Result<void>>
}
