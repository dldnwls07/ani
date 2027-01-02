import { supabaseBrowser } from '../client'
import { addDays, format } from 'date-fns'
import {
  LocationData,
  NewSchedule,
  Schedule,
  ScheduleAttendee,
  ScheduleType,
  ScheduleUpdate,
} from '@/domain/schedule/entities/Schedule'
import { IScheduleRepository } from '@/domain/schedule/repositories/IScheduleRepository'
import { parseLocalDateString } from '@/domain/shared/localDate'
import { DateRange, UUID, Result } from '@/domain/shared/types'

interface ScheduleRow {
  id: string
  couple_id: string
  creator_id: string
  title: string
  description: string | null
  start_datetime: string
  end_datetime: string
  is_all_day: boolean
  location_data: LocationData | null
  schedule_type: string
  start_date: string | null
  end_date: string | null
  attendee: ScheduleAttendee | null
  recurrence_rule: string | null
  time_zone: string | null
  recurring_schedule_id: string | null
  original_date: string | null
  is_cancelled: boolean
  created_at: string
  updated_at: string
}

/** Midnight where the viewer is. Rows from before all-day dates existed only have the instant. */
function dayOrInstant(day: string | null, instant: string): string {
  const midnight = day ? parseLocalDateString(day) : null
  return midnight ? midnight.toISOString() : instant
}

const INVALID_TIMES = '일정의 날짜와 시간을 다시 확인해 주세요.'

/** Half a change of the times would leave the stored days and instants telling different stories. */
function hasUsableTimes({ startDatetime, endDatetime, isAllDay }: Partial<Schedule>): boolean {
  if (startDatetime === undefined && endDatetime === undefined && isAllDay === undefined) return true
  if (!startDatetime || !endDatetime || isAllDay === undefined) return false
  return !Number.isNaN(Date.parse(startDatetime)) && !Number.isNaN(Date.parse(endDatetime))
}

function toRow(data: Partial<Schedule>): Record<string, unknown> {
  const isAllDay = data.isAllDay && data.startDatetime && data.endDatetime
  const toDay = (instant: string) => format(new Date(instant), 'yyyy-MM-dd')
  return {
    couple_id: data.coupleId,
    creator_id: data.creatorId,
    title: data.title,
    description: data.description,
    start_datetime: data.startDatetime,
    end_datetime: data.endDatetime,
    is_all_day: data.isAllDay,
    ...(data.isAllDay !== undefined && {
      start_date: isAllDay ? toDay(data.startDatetime!) : null,
      end_date: isAllDay ? toDay(data.endDatetime!) : null,
    }),
    location_data: data.locationData,
    schedule_type: data.scheduleType,
    attendee: data.attendee,
    recurrence_rule: data.recurrenceRule,
    time_zone: data.timeZone,
    recurring_schedule_id: data.recurringScheduleId,
    original_date: data.originalDate,
    is_cancelled: data.isCancelled,
  }
}

export class SupabaseScheduleRepository implements IScheduleRepository {
  private mapToEntity(row: ScheduleRow): Schedule {
    return {
      id: row.id,
      coupleId: row.couple_id,
      creatorId: row.creator_id,
      title: row.title,
      description: row.description || '',
      startDatetime: dayOrInstant(row.start_date, row.start_datetime),
      endDatetime: dayOrInstant(row.end_date, row.end_datetime),
      isAllDay: row.is_all_day,
      locationData: row.location_data ?? null,
      scheduleType: row.schedule_type as ScheduleType,
      attendee: row.attendee,
      recurrenceRule: row.recurrence_rule,
      timeZone: row.time_zone,
      recurringScheduleId: row.recurring_schedule_id,
      originalDate: row.original_date,
      isCancelled: row.is_cancelled,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }
  }

  async findById(id: UUID): Promise<Result<Schedule>> {
    const { data, error } = await supabaseBrowser.from('schedules').select('*').eq('id', id).single()

    if (error) return { data: null, error: error.message }
    return { data: this.mapToEntity(data as ScheduleRow), error: null }
  }

  async findByRange(coupleId: UUID, { start, end }: DateRange): Promise<Result<Schedule[]>> {
    const { data, error } = await supabaseBrowser
      .from('schedules')
      .select('*')
      .eq('couple_id', coupleId)
      // All-day schedules are stored with the midnight of another time zone at worst, so the
      // window is a day wider here. All exceptions are needed: one moved out of the range still
      // replaces an occurrence inside it.
      .or(
        `recurring_schedule_id.not.is.null,and(start_datetime.lt.${addDays(end, 1).toISOString()},or(recurrence_rule.not.is.null,end_datetime.gte.${addDays(start, -1).toISOString()}))`
      )
      .order('start_datetime', { ascending: true })

    if (error) return { data: null, error: error.message }
    return {
      data: ((data ?? []) as ScheduleRow[]).map((row) => this.mapToEntity(row)),
      error: null,
    }
  }

  async create(schedule: NewSchedule): Promise<Result<Schedule>> {
    if (!hasUsableTimes(schedule)) return { data: null, error: INVALID_TIMES }
    const { data, error } = await supabaseBrowser
      .from('schedules')
      .insert(toRow(schedule))
      .select()
      .single()

    if (error) return { data: null, error: error.message }
    return { data: this.mapToEntity(data as ScheduleRow), error: null }
  }

  async update(id: UUID, changes: ScheduleUpdate): Promise<Result<Schedule>> {
    if (!hasUsableTimes(changes)) return { data: null, error: INVALID_TIMES }
    const { data: updated, error } = await supabaseBrowser
      .from('schedules')
      .update({ ...toRow(changes), updated_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .single()

    if (error) return { data: null, error: error.message }
    return { data: this.mapToEntity(updated as ScheduleRow), error: null }
  }

  async delete(id: UUID): Promise<Result<void>> {
    const { data, error } = await supabaseBrowser
      .from('schedules')
      .delete()
      .eq('id', id)
      .select('id')

    if (error) return { data: null, error: error.message }
    if (!data || data.length === 0) {
      return { data: null, error: '본인이 만든 일정만 삭제할 수 있습니다.' }
    }
    return { data: null, error: null }
  }
}
