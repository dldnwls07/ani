import type { SupabaseClient } from '@supabase/supabase-js'
import { supabaseBrowser } from '../client'
import { query } from '../query'
import { Reminder } from '@/domain/schedule/entities/Reminder'
import { IReminderRepository } from '@/domain/schedule/repositories/IReminderRepository'
import { Result, UUID } from '@/domain/shared/types'

interface ReminderRow {
  schedule_id: string
  minutes_before: number
}

export class SupabaseReminderRepository implements IReminderRepository {
  constructor(private readonly client: SupabaseClient = supabaseBrowser) {}

  async findMine(): Promise<Result<Reminder[]>> {
    // RLS returns only the caller's rows.
    return query(
      () =>
        this.client
          .from('schedule_reminders')
          .select('schedule_id, minutes_before')
          // The server caps an answer at 1000 rows. What is dropped then is the oldest.
          .order('created_at', { ascending: false }),
      (rows: ReminderRow[]) =>
        rows.map((row) => ({ scheduleId: row.schedule_id, minutesBefore: row.minutes_before }))
    )
  }

  async save(userId: UUID, { scheduleId, minutesBefore }: Reminder): Promise<Result<void>> {
    return query(
      () =>
        this.client
          .from('schedule_reminders')
          .upsert({ user_id: userId, schedule_id: scheduleId, minutes_before: minutesBefore }),
      () => undefined
    )
  }

  async delete(userId: UUID, scheduleId: UUID): Promise<Result<void>> {
    return query(
      () =>
        this.client
          .from('schedule_reminders')
          .delete()
          .eq('user_id', userId)
          .eq('schedule_id', scheduleId),
      () => undefined
    )
  }
}
