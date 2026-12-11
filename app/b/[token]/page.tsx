import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { ClockIcon } from 'lucide-react'
import { BillLines, formatPaidDate } from '@/components/bill-lines'
import { Skeleton } from '@/components/ui/skeleton'
import { isBillToken } from '@/lib/bills/bill-token'
import { prisma } from '@/lib/core/db'
import { formatPeso } from '@/lib/core/money'
import { formatWeekRange } from '@/lib/core/time'
import { billFor, orderForBill, weekPrices } from '@/lib/bills/week-bills'
import { cn } from '@/lib/core/utils'
import { shareMetadata } from '@/lib/share/share'
import { billLinkPreview } from './preview'

export async function generateMetadata({ params }: PageProps<'/b/[token]'>): Promise<Metadata> {
  const { token } = await params
  return {
    title: 'Your bill',
    // A personal link: keep it out of search results.
    robots: { index: false, follow: false },
    ...shareMetadata(await billLinkPreview(token), `/b/${encodeURIComponent(token)}`),
  }
}

/** A suki's bill, read-only, from the link the owner sends them. No sign-in. */
export default function BillPage({ params }: PageProps<'/b/[token]'>) {
  return (
    <Suspense fallback={<BillSkeleton />}>
      <Bill params={params} />
    </Suspense>
  )
}

async function Bill({ params }: Pick<PageProps<'/b/[token]'>, 'params'>) {
  const { token } = await params
  const bill = isBillToken(token)
    ? await prisma.bill.findUnique({
        where: { token },
        select: { paidAt: true, order: { select: { ...orderForBill, week: { select: { cutoffAt: true } } } } },
      })
    : null
  if (!bill) notFound()

  const { order } = bill
  const heading = (
    <>
      <h1 className="font-heading text-2xl font-semibold tracking-tight">Your bill</h1>
      <p className="mt-1 text-muted-foreground">
        For <span className="font-medium text-foreground">{order.suki.name}</span> · Week of{' '}
        {formatWeekRange(order.week.cutoffAt)}
      </p>
    </>
  )

  // Reopened by the owner to change something: show the bill again once it is packed again.
  if (!order.packedAt) {
    return (
      <>
        {heading}
        <div className="mt-4 flex items-start gap-3 rounded-lg bg-muted px-4 py-3 text-muted-foreground">
          <ClockIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
          <p>Your bill is being updated. Check this link again soon.</p>
        </div>
      </>
    )
  }

  const amounts = billFor(order, await weekPrices(order.weekId))
  const paid = bill.paidAt !== null

  return (
    <>
      {heading}
      <div
        className={cn(
          'mt-4 flex items-baseline justify-between gap-4 rounded-lg px-4 py-3',
          paid ? 'bg-accent text-accent-foreground' : 'border bg-card',
        )}
      >
        <div>
          <p className="text-base font-semibold">{paid ? 'Paid' : 'Unpaid'}</p>
          {bill.paidAt && <p>on {formatPaidDate(bill.paidAt)}</p>}
        </div>
        <p className="text-xl font-semibold tabular-nums">{formatPeso(amounts.total)}</p>
      </div>
      <section aria-label="Bill" className="mt-4 rounded-lg border bg-card px-4">
        <BillLines amounts={amounts} />
      </section>
      <p className="mt-2 px-1 text-muted-foreground">
        Amounts are for what was packed. Replacements are free.
      </p>
    </>
  )
}

function BillSkeleton() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-8 w-32" />
      <Skeleton className="h-4 w-56" />
      <Skeleton className="h-14 w-full rounded-lg" />
      <Skeleton className="h-72 w-full rounded-lg" />
    </div>
  )
}
