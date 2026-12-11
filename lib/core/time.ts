import { tz, TZDate } from '@date-fns/tz'
import { addDays, format, startOfWeek } from 'date-fns'

// Timestamps are stored in UTC and always converted to Manila time explicitly,
// never through the server's TZ setting. Manila has no DST: 4:00 PM is 08:00 UTC.
export const MANILA = 'Asia/Manila'

const THURSDAY = 4
const SATURDAY = 6
const CUTOFF_HOUR = 16

/** Default cutoff for a new week: the first Saturday 4:00 PM Manila time after `now`. */
export function nextCutoff(now: Date): Date {
  const local = new TZDate(now, MANILA)
  const daysToSaturday = (SATURDAY - local.getDay() + 7) % 7
  let cutoff: Date = new TZDate(
    local.getFullYear(),
    local.getMonth(),
    local.getDate() + daysToSaturday,
    CUTOFF_HOUR,
    0,
    0,
    0,
    MANILA,
  )
  // Saturday at or after 4:00 PM: this week's cutoff has passed, use next Saturday's.
  if (cutoff.getTime() <= now.getTime()) cutoff = addDays(cutoff, 7)
  return new Date(cutoff.getTime())
}

/** Orders are accepted up to, but not at, the week's cutoff. */
export function isOrderingOpen(week: { cutoffAt: Date }, now: Date): boolean {
  return now.getTime() < week.cutoffAt.getTime()
}

/** An instant in Manila time, e.g. "Sat, Dec 12, 4:00 PM". */
export function formatManila(date: Date, pattern = 'EEE, MMM d, h:mm a'): string {
  return format(date, pattern, { in: tz(MANILA) })
}

/**
 * Time left until a moment, e.g. "2d 04:12:30", or "04:12:30" under a day. Part seconds count
 * as a whole second, so it reads "00:00:00" exactly when the moment is reached, never before.
 */
export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000))
  const days = Math.floor(total / 86_400)
  const clock = [Math.floor(total / 3600) % 24, Math.floor(total / 60) % 60, total % 60]
    .map((n) => String(n).padStart(2, '0'))
    .join(':')
  return days > 0 ? `${days}d ${clock}` : clock
}

/** The Thursday, in Manila, that starts the cycle a cutoff belongs to. */
function weekStart(cutoffAt: Date): Date {
  return startOfWeek(cutoffAt, { weekStartsOn: THURSDAY, in: tz(MANILA) })
}

/** The Thursday-to-Tuesday cycle a cutoff belongs to, e.g. "Dec 10 – Dec 15". */
export function formatWeekRange(cutoffAt: Date): string {
  const thursday = weekStart(cutoffAt)
  const tuesday = addDays(thursday, 5)
  return `${formatManila(thursday, 'MMM d')} – ${formatManila(tuesday, 'MMM d')}`
}

/** The first day of a cutoff's cycle, e.g. "Dec 10": a week's short name, as on a chart's axis. */
export function formatWeekStart(cutoffAt: Date): string {
  return formatManila(weekStart(cutoffAt), 'MMM d')
}
