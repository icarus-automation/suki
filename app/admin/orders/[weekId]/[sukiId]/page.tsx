import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { ArchiveIcon, CarrotIcon, ClockIcon, PackageCheckIcon } from 'lucide-react'
import { EmptyState } from '@/components/empty-state'
import { OrderForm } from '@/components/order-form'
import { OrderLines } from '@/components/order-lines'
import { PageHeader } from '@/components/page-header'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { requireOwner } from '@/lib/core/auth'
import { prisma } from '@/lib/core/db'
import { photoUrl } from '@/lib/core/r2'
import { pieceGrams } from '@/lib/items/pieces'
import { savedOrder } from '@/lib/orders/orders'
import { formatManila, formatWeekRange, isOrderingOpen } from '@/lib/core/time'
import { saveOwnerOrder } from '../../../actions'
import { WeekStatus } from '../../../week-status'

export const metadata: Metadata = { title: 'Edit order' }

type Props = PageProps<'/admin/orders/[weekId]/[sukiId]'>

/** The owner adds or changes a suki's order for any week, also after the cutoff (pahabol). */
export default function EditOrderPage({ params }: Props) {
  return (
    <Suspense fallback={<EditOrderSkeleton />}>
      <EditOrder params={params} />
    </Suspense>
  )
}

async function EditOrder({ params }: Pick<Props, 'params'>) {
  await requireOwner()
  const { weekId, sukiId } = await params

  const [week, suki] = await Promise.all([
    prisma.week.findUnique({
      where: { id: weekId },
      select: {
        id: true,
        cutoffAt: true,
        prices: {
          orderBy: { item: { name: 'asc' } },
          select: {
            unitPrice: true,
            item: { select: { id: true, name: true, unit: true, gramsPerPiece: true, photoKey: true } },
          },
        },
      },
    }),
    prisma.suki.findUnique({
      where: { id: sukiId },
      select: {
        id: true,
        name: true,
        active: true,
        orders: {
          where: { weekId },
          select: {
            note: true,
            pahabol: true,
            packedAt: true,
            lines: {
              orderBy: { item: { name: 'asc' } },
              select: { itemId: true, quantity: true, orderedPieces: true, item: { select: { name: true, unit: true } } },
            },
          },
        },
      },
    }),
  ])
  if (!week || !suki) notFound()

  const order = suki.orders[0] ?? null
  const open = isOrderingOpen(week, new Date())

  const header = (
    <PageHeader
      back={{ href: `/admin/orders/${week.id}`, label: 'Orders' }}
      title={order ? `${suki.name}’s order` : `New order for ${suki.name}`}
      badge={order?.pahabol ? <Badge>Pahabol</Badge> : <WeekStatus open={open} />}
      description={`Week of ${formatWeekRange(week.cutoffAt)}. Orders ${open ? 'close' : 'closed'} ${formatManila(week.cutoffAt)} (Manila time).`}
    />
  )

  // An archived suki gets no new order. An order they already have stays, and can still be changed.
  if (!suki.active && !order) {
    return (
      <>
        {header}
        <EmptyState
          icon={<ArchiveIcon />}
          title={`${suki.name} is archived`}
          description="Reactivate them on the Suki page to add an order."
          action={
            <Link href="/admin/suki?show=archived" className={buttonVariants()}>
              Go to Suki
            </Link>
          }
        />
      </>
    )
  }

  if (week.prices.length === 0) {
    return (
      <>
        {header}
        <EmptyState
          icon={<CarrotIcon />}
          title="Nothing on sale this week"
          description="Set this week’s prices first, then add the order."
          action={
            <Link href={`/admin/weeks/${week.id}`} className={buttonVariants()}>
              Set prices
            </Link>
          }
        />
      </>
    )
  }

  // A packed order is billed and locked: it changes only after the owner reopens it.
  if (order?.packedAt) {
    const priceByItem = new Map(week.prices.map(({ item, unitPrice }) => [item.id, unitPrice]))
    return (
      <>
        {header}
        <div className="mb-4 flex flex-col items-start gap-3 rounded-lg bg-accent px-4 py-3 text-accent-foreground sm:flex-row sm:items-center">
          <PackageCheckIcon aria-hidden className="size-4 shrink-0" />
          <p className="flex-1">This order is packed. Reopen it on its packing page to change it.</p>
          <Link href={`/admin/packing/${week.id}/${suki.id}`} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
            Go to Packing
          </Link>
        </div>
        <section aria-label="Order" className="rounded-lg border bg-card px-4 py-1">
          <OrderLines
            lines={order.lines.map((line) => ({
              itemId: line.itemId,
              name: line.item.name,
              unit: line.item.unit,
              quantity: line.quantity,
              orderedPieces: line.orderedPieces,
              unitPrice: priceByItem.get(line.itemId) ?? null,
            }))}
          />
        </section>
      </>
    )
  }

  return (
    <>
      {header}
      {!open && (
        <div className="mb-4 flex items-start gap-3 rounded-lg bg-accent px-4 py-3 text-accent-foreground">
          <ClockIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
          <p>
            {order?.pahabol
              ? 'This is a pahabol order. It was added or changed after orders closed.'
              : 'Orders for this week are closed. Saving marks this order pahabol, a late order.'}
          </p>
        </div>
      )}
      <OrderForm
        weekId={week.id}
        items={week.prices.map(({ item, unitPrice }) => ({
          id: item.id,
          name: item.name,
          unit: item.unit,
          unitPrice: unitPrice.toFixed(2),
          gramsPerPiece: pieceGrams(item),
          photoUrl: photoUrl(item.photoKey),
        }))}
        saved={order && savedOrder(order)}
        save={saveOwnerOrder.bind(null, suki.id)}
        savedMessage={open ? 'Order saved' : 'Order saved as pahabol'}
        barClassName="bottom-3 mx-0 rounded-lg border shadow-md"
      />
    </>
  )
}

function EditOrderSkeleton() {
  return (
    <div>
      <Skeleton className="mb-3 h-5 w-20" />
      <Skeleton className="h-8 w-64" />
      <Skeleton className="mt-2 mb-6 h-4 w-full max-w-md" />
      <Skeleton className="h-96 w-full rounded-lg" />
    </div>
  )
}
