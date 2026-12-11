import type { Metadata } from 'next'
import { connection } from 'next/server'
import { Suspense } from 'react'
import { CarrotIcon, ClockIcon } from 'lucide-react'
import { EmptyState } from '@/components/empty-state'
import { ItemThumb } from '@/components/item-thumb'
import { Wordmark } from '@/components/wordmark'
import { Skeleton } from '@/components/ui/skeleton'
import { prisma } from '@/lib/core/db'
import { formatPeso } from '@/lib/core/money'
import { photoUrl } from '@/lib/core/r2'
import { formatManila, formatWeekRange, isOrderingOpen } from '@/lib/core/time'
import { cn } from '@/lib/core/utils'
import { shareMetadata } from '@/lib/share/share'
import { currentPricesPreview } from './preview'

/** The link preview names the current week, read fresh like the prices below. */
export async function generateMetadata(): Promise<Metadata> {
  return { title: 'This week’s prices', ...shareMetadata(await currentPricesPreview(), '/prices') }
}

// Public and read-only. Suki open this from Messenger, so it is laid out for phones first.
export default function PricesPage() {
  return (
    <div className="flex flex-1 flex-col bg-surface">
      <header className="border-b bg-background">
        <div className="mx-auto flex h-14 w-full max-w-md items-center px-4">
          <Wordmark />
        </div>
      </header>
      <main className="mx-auto w-full max-w-md flex-1 px-4 py-6">
        <h1 className="font-heading text-2xl font-semibold tracking-tight">This week’s prices</h1>
        <Suspense fallback={<PriceListSkeleton />}>
          <PriceList />
        </Suspense>
      </main>
    </div>
  )
}

async function PriceList() {
  // Prices and the open/closed state are read fresh on every visit.
  await connection()

  // The current week is the latest one. Only items priced for it are on sale.
  const week = await prisma.week.findFirst({
    orderBy: { cutoffAt: 'desc' },
    select: {
      cutoffAt: true,
      prices: {
        orderBy: { item: { name: 'asc' } },
        select: { unitPrice: true, item: { select: { id: true, name: true, unit: true, photoKey: true } } },
      },
    },
  })

  if (!week || week.prices.length === 0) {
    return (
      <EmptyState
        className="mt-4"
        icon={<CarrotIcon />}
        title="Prices aren’t posted yet"
        description="Check back soon."
      />
    )
  }

  const open = isOrderingOpen(week, new Date())
  const cutoff = formatManila(week.cutoffAt, 'EEEE, MMM d, h:mm a')

  return (
    <>
      <p className="mt-1 text-muted-foreground">Week of {formatWeekRange(week.cutoffAt)}</p>
      <div
        className={cn(
          'mt-4 flex items-start gap-3 rounded-lg px-4 py-3',
          open ? 'bg-accent text-accent-foreground' : 'bg-muted text-muted-foreground',
        )}
      >
        <ClockIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
        <p>
          {open ? (
            <>
              Order by <strong>{cutoff}</strong> (Manila time).
            </>
          ) : (
            <>
              Orders closed <strong>{cutoff}</strong> (Manila time).
            </>
          )}
        </p>
      </div>
      <ul className="mt-4 divide-y rounded-lg border bg-card">
        {week.prices.map(({ item, unitPrice }) => (
          <li key={item.id} className="flex items-center gap-3 px-4 py-3">
            <ItemThumb name={item.name} photoUrl={photoUrl(item.photoKey)} size="md" />
            <span className="min-w-0 flex-1 text-base font-medium break-words">{item.name}</span>
            <span className="text-right whitespace-nowrap">
              <span className="block text-base font-semibold tabular-nums">{formatPeso(unitPrice)}</span>
              <span className="block text-muted-foreground">per {item.unit}</span>
            </span>
          </li>
        ))}
      </ul>
    </>
  )
}

function PriceListSkeleton() {
  return (
    <div className="mt-2 space-y-4">
      <Skeleton className="h-4 w-36" />
      <Skeleton className="h-11 w-full rounded-lg" />
      <Skeleton className="h-64 w-full rounded-lg" />
    </div>
  )
}
