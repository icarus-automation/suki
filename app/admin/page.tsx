import type { Metadata } from 'next'
import Link from 'next/link'
import { cache, Suspense } from 'react'
import { CalendarDaysIcon, ChevronRightIcon } from 'lucide-react'
import { EmptyState } from '@/components/empty-state'
import { PageHeader } from '@/components/page-header'
import { buttonVariants } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { requireOwner } from '@/lib/core/auth'
import { prisma } from '@/lib/core/db'
import { formatManila, formatWeekRange, isOrderingOpen, nextCutoff } from '@/lib/core/time'
import { CreateWeekButton } from './create-week-button'
import { WeekStatus } from './week-status'

export const metadata: Metadata = { title: 'Weeks' }

export default function WeeksPage() {
  return (
    <>
      <PageHeader
        title="Weeks"
        description="Each week’s order cutoff and prices. One week takes orders at a time."
        action={
          <Suspense fallback={<CreateWeekButton disabled />}>
            <CreateWeekAction />
          </Suspense>
        }
      />
      <Suspense fallback={<WeeksSkeleton />}>
        <Weeks />
      </Suspense>
    </>
  )
}

/** The latest weeks, newest first: the first is the current week. Read once per request. */
const getWeeks = cache(async () => {
  await requireOwner()
  return prisma.week.findMany({
    orderBy: { cutoffAt: 'desc' },
    take: 12,
    select: { id: true, cutoffAt: true, _count: { select: { prices: true } } },
  })
})

async function CreateWeekAction() {
  const [current] = await getWeeks()
  return (
    <CreateWeekButton
      disabled={!!current && isOrderingOpen(current, new Date())}
      label={current ? 'Create next week' : 'Create week'}
    />
  )
}

async function Weeks() {
  const [current, ...past] = await getWeeks()
  const now = new Date()

  if (!current) {
    return (
      <EmptyState
        icon={<CalendarDaysIcon />}
        title="No weeks yet"
        description="Create the first week, set its prices, and start taking orders."
        action={<CreateWeekButton label="Create week" />}
      />
    )
  }

  const open = isOrderingOpen(current, now)
  const onSale = current._count.prices

  return (
    <div className="space-y-8">
      <Card>
        <CardHeader>
          <CardDescription className="text-xs font-medium tracking-wider uppercase">Current week</CardDescription>
          <CardTitle className="text-xl font-semibold">{formatWeekRange(current.cutoffAt)}</CardTitle>
          <CardAction>
            <WeekStatus open={open} />
          </CardAction>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-6 sm:grid-cols-2">
            <div>
              <dt className="text-muted-foreground">{open ? 'Orders close' : 'Orders closed'}</dt>
              <dd className="mt-1 text-lg font-semibold">{formatManila(current.cutoffAt)}</dd>
              <dd className="text-muted-foreground">Manila time</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">On sale</dt>
              <dd className="mt-1 text-lg font-semibold">
                {onSale} {onSale === 1 ? 'item' : 'items'}
              </dd>
              <dd className="text-muted-foreground">priced this week</dd>
            </div>
          </dl>
        </CardContent>
        <CardFooter className="flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-muted-foreground">
            {open
              ? 'Create the next week after orders close.'
              : `Orders are closed. A new week takes orders until ${formatManila(nextCutoff(now))}.`}
          </p>
          <div className="flex flex-wrap gap-2">
            <Link href={`/admin/orders/${current.id}`} className={buttonVariants({ variant: 'outline' })}>
              Orders
              <ChevronRightIcon />
            </Link>
            <Link href={`/admin/weeks/${current.id}`} className={buttonVariants({ variant: 'outline' })}>
              {open ? 'Set prices' : 'View prices'}
              <ChevronRightIcon />
            </Link>
          </div>
        </CardFooter>
      </Card>

      <section aria-labelledby="past-weeks" className="space-y-3">
        <h2 id="past-weeks" className="font-heading text-base font-semibold">
          Past weeks
        </h2>
        {past.length === 0 ? (
          <p className="rounded-lg border border-dashed bg-card px-4 py-6 text-center text-muted-foreground">
            Past weeks show here once you create the next week.
          </p>
        ) : (
          <ul className="divide-y overflow-hidden rounded-lg border bg-card">
            {past.map((week) => {
              const weekOpen = isOrderingOpen(week, now)
              return (
                <li key={week.id}>
                  <Link
                    href={`/admin/weeks/${week.id}`}
                    className="flex items-center gap-4 px-4 py-3 transition-colors hover:bg-muted/50"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{formatWeekRange(week.cutoffAt)}</p>
                      <p className="text-muted-foreground">
                        Orders {weekOpen ? 'close' : 'closed'} {formatManila(week.cutoffAt)}
                      </p>
                    </div>
                    <span className="hidden text-muted-foreground sm:inline">{week._count.prices} on sale</span>
                    <WeekStatus open={weekOpen} />
                    <ChevronRightIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}

function WeeksSkeleton() {
  return (
    <div className="space-y-8">
      <Skeleton className="h-60 w-full rounded-lg" />
      <div className="space-y-3">
        <Skeleton className="h-5 w-24" />
        <Skeleton className="h-32 w-full rounded-lg" />
      </div>
    </div>
  )
}
