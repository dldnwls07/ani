import type { SupabaseClient } from '@supabase/supabase-js'
import { addDays } from 'date-fns'
import { dayOrInstant, toDay } from '../allDay'
import { supabaseBrowser } from '../client'
import { query } from '../query'
import { Schedule } from '@/domain/schedule/entities/Schedule'
import { DeviceEvent } from '@/domain/schedule/ports/IDeviceCalendar'
import { IExternalEventRepository } from '@/domain/schedule/repositories/IExternalEventRepository'
import { normalizeHexColor } from '@/domain/schedule/utils/scheduleColor'
import { DateRange, Result, UUID } from '@/domain/shared/types'

interface ExternalEventRow {
  id: string
  user_id: string
  couple_id: string
  title: string
  start_datetime: string
  end_datetime: string
  is_all_day: boolean
  start_date: string | null
  end_date: string | null
  color: string | null
  created_at: string
}

const toSchedule = (row: ExternalEventRow): Schedule => ({
  id: row.id,
  coupleId: row.couple_id,
  creatorId: row.user_id,
  title: row.title,
  startDatetime: dayOrInstant(row.start_date, row.start_datetime),
  endDatetime: dayOrInstant(row.end_date, row.end_datetime),
  isAllDay: row.is_all_day,
  scheduleType: 'SHARED',
  attendee: 'CREATOR',
  color: normalizeHexColor(row.color),
  isExternal: true,
  createdAt: row.created_at,
})

export class SupabaseExternalEventRepository implements IExternalEventRepository {
  constructor(private readonly client: SupabaseClient = supabaseBrowser) {}

  async findByRange(coupleId: UUID, { start, end }: DateRange): Promise<Result<Schedule[]>> {
    return query(
      () =>
        this.client
          .from('external_events')
          .select('*')
          .eq('couple_id', coupleId)
          // A day wider, because an all-day event holds the midnight of the phone it came from.
          .lt('start_datetime', addDays(end, 1).toISOString())
          .gte('end_datetime', addDays(start, -1).toISOString())
          .order('start_datetime', { ascending: true }),
      (rows: ExternalEventRow[]) => rows.map(toSchedule)
    )
  }

  async replaceMine(userId: UUID, events: readonly DeviceEvent[]): Promise<Result<void>> {
    return query(
      () =>
        this.client.rpc('replace_external_events', {
          p_user_id: userId,
          p_events: events.map(({ title, startDatetime, endDatetime, isAllDay, color }) => ({
            title,
            start_datetime: startDatetime,
            end_datetime: endDatetime,
            is_all_day: isAllDay,
            start_date: isAllDay ? toDay(startDatetime) : null,
            end_date: isAllDay ? toDay(endDatetime) : null,
            color: normalizeHexColor(color),
          })),
        }),
      () => undefined
    )
  }
}
