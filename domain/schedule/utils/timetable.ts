// ============================================================
// Where the schedules of one day go on a timetable (Domain layer), in minutes since midnight
// ============================================================
import { addDays, startOfDay } from 'date-fns'
import { MinuteRange } from '@/domain/course/utils/freeTime'
import { Schedule } from '@/domain/schedule/entities/Schedule'
import { doesScheduleOverlapDay } from './scheduleDate'

type ScheduleTimes = Pick<Schedule, 'startDatetime' | 'endDatetime' | 'isAllDay'>

export const DAY_MINUTES = 24 * 60
/** Anything shorter is drawn this long, so that its title can be read and tapped. */
const MIN_BLOCK_MINUTES = 30

export function getMinuteOfDay(date: Date): number {
  return date.getHours() * 60 + date.getMinutes()
}

/** Whether it belongs above the timetable: it says what the day is about, not when. */
export function fillsDay(
  schedule: ScheduleTimes,
  day: Date
): boolean {
  if (schedule.isAllDay) return true
  const midnight = startOfDay(day)
  return (
    new Date(schedule.startDatetime) <= midnight &&
    new Date(schedule.endDatetime) >= addDays(midnight, 1)
  )
}

/** Cuts a timed schedule down to the days it fills. Null when there are none. */
export function toWholeDays<T extends ScheduleTimes>(schedule: T): T | null {
  if (schedule.isAllDay) return schedule
  const start = new Date(schedule.startDatetime)
  const midnight = startOfDay(start)
  const from = start > midnight ? addDays(midnight, 1) : midnight
  const to = startOfDay(new Date(schedule.endDatetime))
  return to > from
    ? { ...schedule, startDatetime: from.toISOString(), endDatetime: to.toISOString() }
    : null
}

/** The part of a timed schedule that lies on `day`. */
function toMinutesOn({ startDatetime, endDatetime }: Schedule, day: Date): MinuteRange {
  const midnight = startOfDay(day)
  const start = new Date(startDatetime)
  const end = new Date(endDatetime)
  const from = start < midnight ? 0 : getMinuteOfDay(start)
  return { start: from, end: end >= addDays(midnight, 1) ? DAY_MINUTES : Math.max(from, getMinuteOfDay(end)) }
}

const getTimedOn = (schedules: readonly Schedule[], day: Date) =>
  schedules
    .filter((schedule) => doesScheduleOverlapDay(schedule, day) && !fillsDay(schedule, day))
    .map((schedule) => ({ schedule, minutes: toMinutesOn(schedule, day) }))

export function getBusyMinutes(schedules: readonly Schedule[], day: Date): MinuteRange[] {
  return getTimedOn(schedules, day).map(({ minutes }) => minutes)
}

/** The half of the day's column a schedule belongs to, or both halves. */
export type TimetableSide = 'LEFT' | 'RIGHT' | 'BOTH'

export interface TimetableBlock {
  readonly schedule: Schedule
  /** What is drawn, which can be longer than a short schedule. */
  readonly minutes: MinuteRange
  /** Position across the column, as fractions of its width. */
  readonly left: number
  readonly width: number
}

interface Placed {
  schedule: Schedule
  minutes: MinuteRange
  side: TimetableSide
  lane: number
}

/** Keeps what is drawn inside the day and long enough to read. */
export function toDrawnMinutes({ start, end }: MinuteRange): MinuteRange {
  const from = Math.min(start, DAY_MINUTES - MIN_BLOCK_MINUTES)
  return { start: from, end: Math.min(DAY_MINUTES, Math.max(end, from + MIN_BLOCK_MINUTES)) }
}

/** Shares the width among schedules that overlap each other, directly or through another one. */
function toBlocks(cluster: readonly Placed[]): TimetableBlock[] {
  const countLanes = (side: TimetableSide) =>
    Math.max(0, ...cluster.filter((item) => item.side === side).map(({ lane }) => lane + 1))
  const left = countLanes('LEFT')
  const both = countLanes('BOTH')
  const right = countLanes('RIGHT')
  // Each person keeps their own half unless something for both is in the way.
  const isSplit = both === 0
  const total = left + both + right
  const areas: Record<TimetableSide, { from: number; width: number }> = {
    LEFT: { from: 0, width: isSplit ? 0.5 / left : 1 / total },
    BOTH: { from: left / total, width: 1 / total },
    RIGHT: isSplit
      ? { from: 0.5, width: 0.5 / right }
      : { from: (left + both) / total, width: 1 / total },
  }
  return cluster.map(({ schedule, minutes, side, lane }) => ({
    schedule,
    minutes,
    left: areas[side].from + lane * areas[side].width,
    width: areas[side].width,
  }))
}

/** Places the timed schedules of a day so that none covers another. */
export function layoutDay(
  schedules: readonly Schedule[],
  day: Date,
  sideOf: (schedule: Schedule) => TimetableSide = () => 'BOTH'
): TimetableBlock[] {
  const items = getTimedOn(schedules, day)
    .map(({ schedule, minutes }) => ({ schedule, minutes: toDrawnMinutes(minutes) }))
    .sort((a, b) => a.minutes.start - b.minutes.start || b.minutes.end - a.minutes.end)

  const blocks: TimetableBlock[] = []
  let cluster: Placed[] = []
  let clusterEnd = 0
  for (const { schedule, minutes } of items) {
    if (minutes.start >= clusterEnd) {
      blocks.push(...toBlocks(cluster))
      cluster = []
    }
    const side = sideOf(schedule)
    const isTaken = (lane: number) =>
      cluster.some((other) => other.side === side && other.lane === lane && other.minutes.end > minutes.start)
    let lane = 0
    while (isTaken(lane)) lane += 1
    cluster.push({ schedule, minutes, side, lane })
    clusterEnd = Math.max(clusterEnd, minutes.end)
  }
  return [...blocks, ...toBlocks(cluster)]
}

/** Steps in which a schedule is moved by hand. */
export const MOVE_STEP_MINUTES = 15

/** Where a schedule starts after it is moved by `delta` minutes: on a step, and still on its day. */
export function getMovedStart(start: number, delta: number): number {
  const snapped = Math.round((start + delta) / MOVE_STEP_MINUTES) * MOVE_STEP_MINUTES
  const moved = Math.min(DAY_MINUTES - MOVE_STEP_MINUTES, Math.max(0, snapped))
  // Snapping and the end of the day must not send it the other way.
  return delta > 0 ? Math.max(start, moved) : Math.min(start, moved)
}
