import type { Metadata } from 'next'
import { connection } from 'next/server'
import { Suspense } from 'react'
import {
  BedDoubleIcon,
  BookOpenIcon,
  CalendarDaysIcon,
  ClipboardCheckIcon,
  ClockIcon,
  InfoIcon,
  PackageIcon,
  ReceiptTextIcon,
  TagIcon,
  TruckIcon,
  type LucideIcon,
} from 'lucide-react'
import { Wordmark } from '@/components/wordmark'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { prisma } from '@/lib/db'
import { countdownTarget, cycleDates, cycleIndex, nextDay, SCHEDULE, type ScheduleDay } from '@/lib/schedule'
import { formatManila } from '@/lib/time'
import { cn } from '@/lib/utils'
import { CutoffCountdown } from './cutoff-countdown'

export const metadata: Metadata = {
  title: 'Weekly operations guide',
  description: 'Today’s stage of the weekly cycle, what to do each day, and when orders close.',
  robots: { index: false, follow: false },
}

/** Each day's icon in the timeline, by day of the cycle. */
const STAGE_ICONS: Record<string, LucideIcon> = {
  Thursday: ClipboardCheckIcon,
  Friday: TagIcon,
  Saturday: ClockIcon,
  Sunday: PackageIcon,
  Monday: TruckIcon,
  Tuesday: ReceiptTextIcon,
  Wednesday: BedDoubleIcon,
}

// Public and read-only. The owner's staff are not app users: they open this without signing
// in to learn the weekly routine. It is visited rarely, mostly on a computer, so it is laid
// out for desktop first and stacks into one column below tablet width.
export default function SchedulePage() {
  return (
    <div className="flex flex-1 flex-col bg-surface">
      <header className="border-b bg-background">
        <div className="mx-auto flex h-16 w-full max-w-5xl items-center gap-3 px-4 sm:gap-4 sm:px-6">
          <Wordmark />
          <span aria-hidden className="h-6 w-px shrink-0 bg-border" />
          <h1 className="min-w-0 truncate font-heading font-semibold tracking-tight sm:text-lg">
            Weekly operations guide
          </h1>
          <p className="ml-auto inline-flex shrink-0 items-center gap-1.5 rounded-full bg-accent px-3 py-1 text-xs font-medium text-accent-foreground">
            <BookOpenIcon aria-hidden className="size-4" />
            <span className="max-sm:hidden">Staff guide ·</span> Read-only
          </p>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-6 pb-12 sm:px-6 md:pt-8">
        <Suspense fallback={<ScheduleSkeleton />}>
          <Schedule />
        </Suspense>
      </main>
    </div>
  )
}

async function Schedule() {
  // "Today" is the Manila day of this request, never the day the page was built.
  await connection()
  const now = new Date()
  const today = cycleIndex(now)
  const stage = SCHEDULE[today]
  const next = nextDay(today)

  // The current week is the latest one, as on /prices.
  const week = await prisma.week.findFirst({ orderBy: { cutoffAt: 'desc' }, select: { cutoffAt: true } })
  const cutoff = countdownTarget(week, now)

  return (
    <>
      <section aria-labelledby="today-stage" className="overflow-hidden rounded-lg border bg-card md:flex">
        <div className="min-w-0 flex-1 p-5 md:p-6">
          <p className="text-muted-foreground">{formatManila(now, 'EEEE, MMMM d')}</p>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
            <h2 id="today-stage" className="font-heading text-3xl font-bold tracking-tight">
              {stage.stage}
            </h2>
            <Badge variant="soft" className="h-6 px-2.5 text-sm">
              Today
            </Badge>
          </div>
          <Activities day={stage} className="mt-4 text-base" />
          <p className="mt-4 text-base">
            <span className="text-muted-foreground">Next:</span> <strong>{next.stage}</strong> on {next.day}
          </p>
        </div>
        {cutoff && (
          // Only while the current week takes orders.
          <div className="border-t bg-linear-to-br from-card from-40% to-accent p-5 md:flex md:w-80 md:shrink-0 md:items-center md:border-t-0 md:border-l md:p-6 lg:w-96">
            <CutoffCountdown
              cutoffAt={cutoff.getTime()}
              serverNow={now.getTime()}
              cutoffLabel={formatManila(cutoff)}
            />
          </div>
        )}
      </section>

      <CycleStrip now={now} today={today} />

      <section aria-labelledby="weekly-schedule" className="mt-8">
        <h2 id="weekly-schedule" className="sr-only">
          Weekly schedule
        </h2>
        <ol>
          {SCHEDULE.map((day, i) => (
            <TimelineDay key={day.day} day={day} isToday={i === today} />
          ))}
        </ol>
      </section>
    </>
  )
}

/** One day of the timeline: its node on the line, then its card. Only today's is highlighted. */
function TimelineDay({ day, isToday }: { day: ScheduleDay; isToday: boolean }) {
  const Icon = STAGE_ICONS[day.day] ?? CalendarDaysIcon
  return (
    <li aria-current={isToday ? 'date' : undefined} className="group flex gap-3 py-1.5 sm:gap-5">
      {/* The line runs from the first day's node to the last day's. */}
      <div aria-hidden className="relative flex w-4 shrink-0 items-center justify-center">
        <span className="absolute -inset-y-1.5 left-1/2 w-0.5 -translate-x-1/2 bg-primary/20 group-first:top-1/2 group-last:bottom-1/2" />
        <span
          className={cn(
            'relative size-4 rounded-full border-2 border-primary',
            isToday ? 'bg-primary ring-4 ring-accent' : 'bg-surface',
          )}
        />
      </div>
      <div
        className={cn(
          'min-w-0 flex-1 rounded-lg border md:flex',
          isToday ? 'border-primary/40 bg-accent' : 'bg-card',
        )}
      >
        <div className="flex items-center gap-3 p-4 md:w-64 md:shrink-0 lg:w-72">
          <span
            aria-hidden
            className={cn(
              'flex size-10 shrink-0 items-center justify-center rounded-full text-primary',
              isToday ? 'bg-card' : 'bg-accent',
            )}
          >
            <Icon className="size-5" />
          </span>
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-xs font-medium tracking-wider text-muted-foreground uppercase">
              {day.day}
              {isToday && <Badge className="tracking-normal normal-case">Today</Badge>}
            </p>
            <h3 className="text-lg font-semibold">{day.stage}</h3>
          </div>
        </div>
        <div
          className={cn(
            'flex flex-1 flex-col justify-center border-t px-4 py-3 md:my-3 md:border-t-0 md:border-l md:px-6 md:py-1',
            isToday && 'border-primary/20',
          )}
        >
          <Activities day={day} />
        </div>
      </div>
    </li>
  )
}

/** A day's activities, each time as a green chip, or the no-activities note on the rest day. */
function Activities({ day, className }: { day: ScheduleDay; className?: string }) {
  if (day.activities.length === 0) {
    const last = day === SCHEDULE[SCHEDULE.length - 1]
    return (
      <p className={cn('flex items-start gap-2 rounded-lg bg-muted px-3 py-2 text-muted-foreground', className)}>
        <InfoIcon aria-hidden className="mt-[0.2em] size-4 shrink-0" />
        <span>No activities.{last && ` The next cycle starts ${SCHEDULE[0].day}.`}</span>
      </p>
    )
  }
  return (
    <ul className={cn('list-disc space-y-1 pl-5 marker:text-primary', className)}>
      {day.activities.map((activity) => (
        <li key={activity.text} className="break-words">
          {activity.time && (
            <span className="mr-2 inline-block rounded-full bg-primary/10 px-2 text-sm font-semibold whitespace-nowrap text-primary tabular-nums">
              {activity.time}
            </span>
          )}
          {activity.text}
        </li>
      ))}
    </ul>
  )
}

/** Thursday to Wednesday of the current cycle, with today filled in the brand green. */
function CycleStrip({ now, today }: { now: Date; today: number }) {
  const dates = cycleDates(now)
  return (
    <section
      aria-labelledby="this-cycle"
      className="mt-4 flex flex-col gap-3 rounded-lg border bg-accent/60 p-3 md:flex-row md:items-center md:gap-6 md:py-2.5 md:pr-3 md:pl-5"
    >
      <h2 id="this-cycle" className="flex shrink-0 items-center gap-2 text-base text-accent-foreground">
        <CalendarDaysIcon aria-hidden className="size-5" />
        <span>
          <strong className="font-semibold">This cycle</strong> (Thu – Wed)
        </span>
      </h2>
      <ol className="grid flex-1 grid-cols-7 gap-1.5 md:gap-2">
        {SCHEDULE.map((day, i) => (
          <li
            key={day.day}
            aria-current={i === today ? 'date' : undefined}
            className={cn(
              'flex flex-col items-center rounded-lg border py-1.5',
              i === today ? 'border-primary bg-primary text-primary-foreground' : 'bg-card',
            )}
          >
            <span aria-hidden className={cn('text-xs font-medium', i !== today && 'text-muted-foreground')}>
              {day.day.slice(0, 3)}
            </span>
            <span aria-hidden className="text-base font-semibold tabular-nums">
              {formatManila(dates[i], 'd')}
            </span>
            <span className="sr-only">{`${day.day}, ${formatManila(dates[i], 'MMMM d')}: ${day.stage}`}</span>
          </li>
        ))}
      </ol>
    </section>
  )
}

function ScheduleSkeleton() {
  return (
    <div>
      <Skeleton className="h-52 w-full" />
      <Skeleton className="mt-4 h-28 w-full md:h-16" />
      <div className="mt-8 space-y-3">
        {SCHEDULE.map((day) => (
          <Skeleton key={day.day} className="h-20 w-full" />
        ))}
      </div>
    </div>
  )
}
