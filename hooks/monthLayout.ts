import { addDays, startOfDay } from 'date-fns'
import { Schedule } from '@/domain/schedule/entities/Schedule'
import { AttendeeForViewer } from '@/domain/schedule/utils/attendee'
import { doesScheduleOverlapDay, getScheduleDaySpan } from '@/domain/schedule/utils/scheduleDate'
import { getScheduleKey } from '@/domain/schedule/utils/recurrence'
import { getScheduleOwner } from './scheduleLabels'

/** One bar of the month grid: a schedule or an anniversary. */
export interface MonthItem {
  key: string
  title: string
  tone: AttendeeForViewer | 'ANNIVERSARY'
  startDatetime: string
  endDatetime: string
  isAllDay: boolean
  /** Missing on an anniversary. */
  schedule?: Schedule
}

export interface MonthSegment {
  item: MonthItem
  /** First and last column (0-6) of the week, both included. */
  from: number
  to: number
  lane: number
}

export interface WeekLayout {
  segments: readonly MonthSegment[]
  /** Per day, how many items did not fit into the lanes. */
  hidden: readonly number[]
}

export function toMonthItems(
  schedules: readonly Schedule[],
  days: readonly Date[],
  anniversariesOn: (day: Date) => readonly string[],
  userId: string | undefined
): MonthItem[] {
  const anniversaries = days.flatMap((day) =>
    // A saved anniversary may share its title with a milestone of the same day.
    anniversariesOn(day).map((title, index): MonthItem => ({
      key: `anniversary-${day.toISOString()}-${index}`,
      title,
      tone: 'ANNIVERSARY',
      startDatetime: startOfDay(day).toISOString(),
      endDatetime: startOfDay(addDays(day, 1)).toISOString(),
      isAllDay: true,
    }))
  )
  const own = schedules.map((schedule): MonthItem => ({
    key: getScheduleKey(schedule),
    title: schedule.title,
    tone: getScheduleOwner(schedule, userId),
    startDatetime: schedule.startDatetime,
    endDatetime: schedule.endDatetime,
    isAllDay: schedule.isAllDay,
    schedule,
  }))
  return [...anniversaries, ...own]
}

type Span = Omit<MonthSegment, 'lane'> & { length: number }

/** Top lane first: anniversaries, then longer schedules, all-day ones, earlier starts. */
function compareSpans(a: Span, b: Span): number {
  return (
    Number(b.item.tone === 'ANNIVERSARY') - Number(a.item.tone === 'ANNIVERSARY') ||
    b.length - a.length ||
    Number(b.item.isAllDay) - Number(a.item.isAllDay) ||
    Date.parse(a.item.startDatetime) - Date.parse(b.item.startDatetime)
  )
}

/** Places the items of one week into rows, so that a multi-day schedule stays one bar. */
export function layoutWeek(week: readonly Date[], items: readonly MonthItem[], maxLanes: number): WeekLayout {
  const spans = items
    .filter((item) => week.some((day) => doesScheduleOverlapDay(item, day)))
    .map((item): Span => {
      const { dayNumber, dayCount } = getScheduleDaySpan(item, week[0])
      const first = 1 - dayNumber
      return {
        item,
        from: Math.max(0, first),
        to: Math.min(week.length - 1, first + dayCount - 1),
        length: dayCount,
      }
    })
    .sort(compareSpans)

  const segments: MonthSegment[] = []
  const hidden = week.map(() => 0)
  for (const { item, from, to } of spans) {
    let lane = 0
    while (segments.some((s) => s.lane === lane && s.from <= to && s.to >= from)) lane += 1
    if (lane < maxLanes) segments.push({ item, from, to, lane })
    else for (let column = from; column <= to; column += 1) hidden[column] += 1
  }
  return { segments, hidden }
}
