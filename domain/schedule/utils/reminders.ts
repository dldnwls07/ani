// ============================================================
// Reminder rules (Domain layer): which alerts a device has to hold right now
// ============================================================
import { addDays, format, subMinutes } from 'date-fns'
import { ko } from 'date-fns/locale'
import { Reminder } from '@/domain/schedule/entities/Reminder'
import { Schedule } from '@/domain/schedule/entities/Schedule'
import { DeviceReminder } from '@/domain/schedule/ports/IReminderScheduler'
import { toEditableRange } from '@/domain/schedule/utils/scheduleDate'
import { DateRange, UUID } from '@/domain/shared/types'

/** iOS drops everything past 64 scheduled alerts. */
export const MAX_DEVICE_REMINDERS = 60

/** What a reminder can be set to, in minutes. An all-day schedule counts from 9 in the morning. */
export const REMINDER_MINUTES = { timed: [0, 10, 30, 60, 1440], allDay: [0, 1440] } as const

/** The choice closest to `minutes`, for a schedule that became all-day or stopped being so. */
export function toOfferedReminder(minutes: number, isAllDay: boolean): number {
  const offered: readonly number[] = REMINDER_MINUTES[isAllDay ? 'allDay' : 'timed']
  return offered.findLast((value) => value <= minutes) ?? 0
}

/** Alerts run out when the app stays closed for longer than this. */
const PLANNED_DAYS = 180

export function getReminderRange(now: Date): DateRange {
  return { start: now, end: addDays(now, PLANNED_DAYS) }
}

/** The schedule a reminder belongs to: a changed day follows its series. */
export function getReminderScheduleId({ id, recurringScheduleId }: Schedule): UUID {
  return recurringScheduleId ?? id
}

/** The nearest alerts of the schedules in `getReminderRange`. */
export function planReminders(
  schedules: readonly Schedule[],
  reminders: readonly Reminder[],
  now: Date
): DeviceReminder[] {
  const minutesById = new Map(
    reminders.map(({ scheduleId, minutesBefore }) => [scheduleId, minutesBefore])
  )
  return schedules
    .flatMap((schedule) => {
      const minutes = minutesById.get(getReminderScheduleId(schedule))
      if (minutes === undefined) return []
      // An all-day schedule starts at 9 here instead of midnight.
      const { start } = toEditableRange(schedule)
      const time = schedule.isAllDay ? '종일' : format(start, 'a h:mm', { locale: ko })
      const day = format(start, 'M월 d일 (EEE)', { locale: ko })
      // The partner may be looking at the same locked phone.
      const isSecret = schedule.scheduleType !== 'SHARED'
      const place = isSecret ? null : schedule.locationData?.name
      return {
        at: subMinutes(start, toOfferedReminder(minutes, schedule.isAllDay)),
        title: isSecret ? '일정 알림' : schedule.title,
        body: `${day} ${time}${place ? ` · ${place}` : ''}`,
      }
    })
    .filter(({ at }) => at > now)
    .sort((a, b) => a.at.getTime() - b.at.getTime())
    .slice(0, MAX_DEVICE_REMINDERS)
}
