import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Suspense, type ReactNode } from 'react'
import { CarrotIcon, ClockIcon, LinkIcon, LockIcon, ShoppingBasketIcon } from 'lucide-react'
import { EmptyState } from '@/components/empty-state'
import { OrderForm, PIECE_ESTIMATE_NOTE } from '@/components/order-form'
import { OrderLines } from '@/components/order-lines'
import { Skeleton } from '@/components/ui/skeleton'
import { prisma } from '@/lib/core/db'
import { formatPeso } from '@/lib/core/money'
import { estimateTotal, savedOrder } from '@/lib/orders/orders'
import { pieceGrams } from '@/lib/items/pieces'
import { photoUrl } from '@/lib/core/r2'
import { isSukiToken } from '@/lib/suki/suki-token'
import { formatManila, formatWeekRange, isOrderingOpen } from '@/lib/core/time'
import { cn } from '@/lib/core/utils'
import { shareMetadata } from '@/lib/share/share'
import { saveSukiOrder } from './actions'
import { orderLinkPreview } from './preview'

export async function generateMetadata({ params }: PageProps<'/o/[token]'>): Promise<Metadata> {
  const { token } = await params
  return {
    title: 'Your order',
    // A personal link: keep it out of search results.
    robots: { index: false, follow: false },
    ...shareMetadata(await orderLinkPreview(token), `/o/${encodeURIComponent(token)}`),
  }
}

const ESTIMATE_NOTE = 'Amounts are estimates. The final bill uses what is actually packed.'

export default function SukiOrderPage({ params }: PageProps<'/o/[token]'>) {
  return (
    <Suspense fallback={<OrderSkeleton />}>
      <SukiOrder params={params} />
    </Suspense>
  )
}

async function SukiOrder({ params }: Pick<PageProps<'/o/[token]'>, 'params'>) {
  const { token } = await params
  const suki = isSukiToken(token)
    ? await prisma.suki.findUnique({ where: { token }, select: { id: true, name: true, active: true } })
    : null
  if (!suki) notFound()
  // An archived suki's link: nothing about them or their orders, and no way to order.
  if (!suki.active) {
    return (
      <EmptyState
        className="mb-6"
        icon={<LinkIcon />}
        title="This link is no longer active"
        description="Message us if you want to order again."
      />
    )
  }

  // The link always opens the current week: the latest one. Only items priced for it are on sale.
  const week = await prisma.week.findFirst({
    orderBy: { cutoffAt: 'desc' },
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
      orders: {
        where: { sukiId: suki.id },
        select: {
          note: true,
          lines: {
            orderBy: { item: { name: 'asc' } },
            select: {
              itemId: true,
              quantity: true,
              orderedPieces: true,
              item: { select: { id: true, name: true, unit: true, photoKey: true } },
            },
          },
        },
      },
    },
  })

  const open = week !== null && isOrderingOpen(week, new Date())
  if (!week || (open && week.prices.length === 0)) {
    return (
      <>
        <Heading name={suki.name} />
        <EmptyState
          className="mt-4 mb-6"
          icon={<CarrotIcon />}
          title="This week’s items aren’t posted yet"
          description="Check back soon. This link shows them once they are posted."
        />
      </>
    )
  }

  const order = week.orders[0] ?? null
  const cutoff = formatManila(week.cutoffAt, 'EEEE, MMM d, h:mm a')

  if (!open) {
    const priceByItem = new Map(week.prices.map((price) => [price.item.id, price.unitPrice]))
    const lines = (order?.lines ?? []).map(({ quantity, orderedPieces, item }) => ({
      itemId: item.id,
      name: item.name,
      unit: item.unit,
      quantity,
      orderedPieces,
      unitPrice: priceByItem.get(item.id) ?? null,
      photoUrl: photoUrl(item.photoKey),
    }))
    const hasPieces = lines.some((line) => line.orderedPieces !== null)
    return (
      <div className="pb-6">
        <Heading name={suki.name} cutoffAt={week.cutoffAt} />
        <Notice icon={<LockIcon aria-hidden />} muted>
          <strong>Orders closed</strong> {cutoff} (Manila time).
        </Notice>
        {order ? (
          <>
            <section aria-label="Your order" className="mt-4 rounded-lg border bg-card px-4 py-1">
              <OrderLines lines={lines} />
              {order.note && (
                <div className="border-t py-3">
                  <p className="text-muted-foreground">Note</p>
                  <p className="break-words whitespace-pre-line">{order.note}</p>
                </div>
              )}
              <div className="flex items-baseline justify-between gap-4 border-t py-3">
                <span className="text-muted-foreground">Estimated total</span>
                <span className="text-lg font-semibold tabular-nums">{formatPeso(estimateTotal(lines))}</span>
              </div>
            </section>
            <p className="mt-2 px-1 text-muted-foreground">{hasPieces ? PIECE_ESTIMATE_NOTE : ESTIMATE_NOTE}</p>
          </>
        ) : (
          <EmptyState
            className="mt-4"
            icon={<ShoppingBasketIcon />}
            title="No order this week"
            description="You didn’t order before the cutoff. Message us if you still need something."
          />
        )}
      </div>
    )
  }

  return (
    <>
      <Heading name={suki.name} cutoffAt={week.cutoffAt} />
      <Notice icon={<ClockIcon aria-hidden />}>
        {order ? (
          <>
            Your order is saved. You can change it until <strong>{cutoff}</strong> (Manila time).
          </>
        ) : (
          <>
            Order by <strong>{cutoff}</strong> (Manila time). You can change your order until then.
          </>
        )}
      </Notice>
      <div className="mt-4 flex flex-1 flex-col">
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
          save={saveSukiOrder.bind(null, token)}
          savedMessage="Order saved"
        />
      </div>
    </>
  )
}

function Heading({ name, cutoffAt }: { name: string; cutoffAt?: Date }) {
  return (
    <>
      <h1 className="font-heading text-2xl font-semibold tracking-tight">Your order</h1>
      <p className="mt-1 text-muted-foreground">
        For <span className="font-medium text-foreground">{name}</span>
        {cutoffAt && <> · Week of {formatWeekRange(cutoffAt)}</>}
      </p>
    </>
  )
}

function Notice({ icon, muted = false, children }: { icon: ReactNode; muted?: boolean; children: ReactNode }) {
  return (
    <div
      className={cn(
        'mt-4 flex items-start gap-3 rounded-lg px-4 py-3 [&>svg]:mt-0.5 [&>svg]:size-4 [&>svg]:shrink-0',
        muted ? 'bg-muted text-muted-foreground' : 'bg-accent text-accent-foreground',
      )}
    >
      {icon}
      <p>{children}</p>
    </div>
  )
}

function OrderSkeleton() {
  return (
    <div className="space-y-4 pb-6">
      <Skeleton className="h-8 w-40" />
      <Skeleton className="h-4 w-56" />
      <Skeleton className="h-11 w-full rounded-lg" />
      <Skeleton className="h-72 w-full rounded-lg" />
    </div>
  )
}
