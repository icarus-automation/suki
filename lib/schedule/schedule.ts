import { tz, TZDate } from '@date-fns/tz'
import { addDays, startOfWeek } from 'date-fns'
import { isOrderingOpen, MANILA } from '../core/time'

/** Something to do on a day of the cycle. `time` is set only where the schedule names one. */
export type Activity = { text: string; time?: string }

/** One day of the weekly cycle: its stage and what to do that day. */
export type ScheduleDay = { day: string; stage: string; activities: readonly Activity[] }

type Cycle = readonly [ScheduleDay, ScheduleDay, ScheduleDay, ScheduleDay, ScheduleDay, ScheduleDay, ScheduleDay]

const THURSDAY = 4

/**
 * The weekly cycle shown on /schedule, Thursday to Wednesday, in that order. It is fixed:
 * to change the schedule, edit it here. It is not stored in the database.
 */
export const SCHEDULE: Cycle = [
  {
    day: 'Thursday',
    stage: 'Availability check',
    activities: [{ text: 'Check supplier availability' }, { text: 'Prepare the initial produce poster' }],
  },
  {
    day: 'Friday',
    stage: 'Price list day',
    activities: [{ text: 'Finalize the price list and poster' }, { text: 'Send the price list and poster to suki' }],
  },
  {
    day: 'Saturday',
    stage: 'Cutoff day',
    activities: [
      { time: '4:00 PM', text: 'Order cutoff' },
      { text: 'Send consolidated supplier orders' },
      { text: 'Allot ½ to 1 kg for pahabol orders' },
      { text: 'Send farm produce orders, such as microgreens and leafy greens, through the farm staff group chat' },
      { time: '8:00 to 11:00 PM', text: 'Receive the Dasma Kadiwa delivery' },
    ],
  },
  {
    day: 'Sunday',
    stage: 'Packing day',
    activities: [
      { text: 'Pick up from local farmers' },
      { text: 'Sort, weigh, and pack suki orders' },
      { text: 'Finalize the lacking-produce list for TJ' },
      { text: 'Set up produce at the Mandaluyong condo' },
      { text: 'Make partial deliveries' },
    ],
  },
  {
    day: 'Monday',
    stage: 'Delivery day',
    activities: [{ text: 'Continue deliveries' }, { text: 'Summarize and consolidate bills' }],
  },
  {
    day: 'Tuesday',
    stage: 'Billing day',
    activities: [{ text: 'Finish deliveries' }, { text: 'Send bills to suki' }, { text: 'Record sales' }],
  },
  { day: 'Wednesday', stage: 'Rest day', activities: [] },
]

/** Where `now` falls in the cycle, by its Manila calendar day: 0 on Thursday to 6 on Wednesday. */
export function cycleIndex(now: Date): number {
  return (new TZDate(now, MANILA).getDay() - THURSDAY + 7) % 7
}

/** The schedule for the Manila day of `now`. */
export function stageAt(now: Date): ScheduleDay {
  return SCHEDULE[cycleIndex(now)]
}

/** The day after the cycle's day `index`. After Wednesday comes the next cycle's Thursday. */
export function nextDay(index: number): ScheduleDay {
  return SCHEDULE[(index + 1) % SCHEDULE.length]
}

/** The Manila midnight of each day of the cycle `now` falls in, Thursday first. */
export function cycleDates(now: Date): Date[] {
  const thursday = startOfWeek(now, { weekStartsOn: THURSDAY, in: tz(MANILA) })
  return SCHEDULE.map((_, i) => addDays(thursday, i))
}

/** The cutoff to count down to: the current week's, while it still takes orders. Otherwise null. */
export function countdownTarget(week: { cutoffAt: Date } | null, now: Date): Date | null {
  return week && isOrderingOpen(week, now) ? week.cutoffAt : null
}
