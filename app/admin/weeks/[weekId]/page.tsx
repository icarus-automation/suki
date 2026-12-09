import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { ArrowLeftIcon, CarrotIcon } from 'lucide-react'
import { EmptyState } from '@/components/empty-state'
import { PageHeader } from '@/components/page-header'
import { buttonVariants } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { requireOwner } from '@/lib/core/auth'
import { prisma } from '@/lib/core/db'
import { photoUrl } from '@/lib/core/r2'
import { formatManila, formatWeekRange, isOrderingOpen } from '@/lib/core/time'
import { WeekStatus } from '../../week-status'
import { WeekPriceForm } from './week-price-form'

export const metadata: Metadata = { title: 'Week prices' }

const BACK = { href: '/admin', label: 'All weeks' }

export default function WeekPage({ params }: PageProps<'/admin/weeks/[weekId]'>) {
  return (
    <Suspense fallback={<WeekSkeleton />}>
      <WeekPrices params={params} />
    </Suspense>
  )
}

async function WeekPrices({ params }: Pick<PageProps<'/admin/weeks/[weekId]'>, 'params'>) {
  await requireOwner()
  const { weekId } = await params

  const week = await prisma.week.findUnique({
    where: { id: weekId },
    select: { id: true, cutoffAt: true, prices: { select: { itemId: true, unitPrice: true } } },
  })
  if (!week) notFound()

  const priceByItem = new Map(week.prices.map((p) => [p.itemId, p.unitPrice.toFixed(2)]))
  // Active items, plus any inactive item that is already priced this week.
  const items = await prisma.item.findMany({
    where: { OR: [{ active: true }, { id: { in: [...priceByItem.keys()] } }] },
    orderBy: { name: 'asc' },
    select: { id: true, name: true, unit: true, active: true, photoKey: true },
  })
  const open = isOrderingOpen(week, new Date())
  const header = {
    back: BACK,
    title: `Week of ${formatWeekRange(week.cutoffAt)}`,
    badge: <WeekStatus open={open} />,
    description: `Orders ${open ? 'close' : 'closed'} ${formatManila(week.cutoffAt)} (Manila time). Leave a price blank to keep an item off sale.`,
  }

  if (items.length === 0) {
    return (
      <>
        <PageHeader {...header} />
        <EmptyState
          icon={<CarrotIcon />}
          title="No items yet"
          description="Add items first, then set their prices here."
          action={
            <Link href="/admin/items" className={buttonVariants()}>
              Add items
            </Link>
          }
        />
      </>
    )
  }

  return (
    <WeekPriceForm
      header={header}
      weekId={week.id}
      items={items.map(({ photoKey, ...item }) => ({
        ...item,
        photoUrl: photoUrl(photoKey),
        price: priceByItem.get(item.id) ?? '',
      }))}
    />
  )
}

function WeekSkeleton() {
  return (
    <div>
      <Link
        href={BACK.href}
        className="mb-3 inline-flex items-center gap-1.5 text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeftIcon className="size-4" aria-hidden />
        {BACK.label}
      </Link>
      <Skeleton className="h-8 w-72" />
      <Skeleton className="mt-2 mb-6 h-4 w-full max-w-md" />
      <Skeleton className="h-96 w-full rounded-lg" />
    </div>
  )
}
