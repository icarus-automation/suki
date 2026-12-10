import Link from 'next/link'
import { notFound } from 'next/navigation'
import Decimal from 'decimal.js'
import { MessageSquareTextIcon, PencilIcon, PlusIcon, UsersIcon } from 'lucide-react'
import type { Unit } from '@/generated/prisma/enums'
import { EmptyState } from '@/components/empty-state'
import { ItemThumb } from '@/components/item-thumb'
import { OrderLines } from '@/components/order-lines'
import { PageHeader } from '@/components/page-header'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { prisma } from '@/lib/core/db'
import { formatPeso, lineTotal, sumLines, type DecimalValue } from '@/lib/core/money'
import { estimateTotal } from '@/lib/orders/orders'
import { formatQuantity } from '@/lib/core/quantity'
import { formatPieces } from '@/lib/items/pieces'
import { photoUrl } from '@/lib/core/r2'
import { formatManila, formatWeekRange, isOrderingOpen } from '@/lib/core/time'
import { cn } from '@/lib/core/utils'
import { WeekStatus } from '../week-status'
import { WeekPicker } from '../week-picker'
import { OrderList } from './order-list'

const item = { select: { id: true, name: true, unit: true, photoKey: true } } as const

type ItemTotal = {
  id: string
  name: string
  unit: Unit
  photoKey: string | null
  /** Null when the item is no longer on sale this week. */
  unitPrice: DecimalValue | null
  /** Ordered by the piece lines count at their estimated kg. */
  quantity: Decimal
  /** Pieces ordered by the piece, part of `quantity` as their estimated kg. */
  pieces: number
}

/**
 * Everything ordered for one week: how much of each item in all, and every suki
 * with their order or none. The caller has already checked for the owner.
 */
export async function WeekOrders({ weekId }: { weekId: string }) {
  const [week, allSuki, recentWeeks] = await Promise.all([
    prisma.week.findUnique({
      where: { id: weekId },
      select: {
        id: true,
        cutoffAt: true,
        prices: { select: { unitPrice: true, item } },
        orders: {
          select: {
            sukiId: true,
            note: true,
            pahabol: true,
            packedAt: true,
            updatedAt: true,
            lines: { orderBy: { item: { name: 'asc' } }, select: { quantity: true, orderedPieces: true, item } },
          },
        },
      },
    }),
    // Active suki, plus any archived suki who ordered this week: their order stays.
    prisma.suki.findMany({
      where: { OR: [{ active: true }, { orders: { some: { weekId } } }] },
      orderBy: { name: 'asc' },
      select: { id: true, name: true, active: true },
    }),
    prisma.week.findMany({ orderBy: { cutoffAt: 'desc' }, take: 12, select: { id: true, cutoffAt: true } }),
  ])
  if (!week) notFound()

  const open = isOrderingOpen(week, new Date())
  const priceByItem = new Map(week.prices.map((price) => [price.item.id, price.unitPrice]))
  const orderBySuki = new Map(week.orders.map((order) => [order.sukiId, order]))

  const ordered = allSuki.flatMap((suki) => {
    const order = orderBySuki.get(suki.id)
    if (!order) return []
    const lines = order.lines.map(({ quantity, orderedPieces, item }) => ({
      itemId: item.id,
      name: item.name,
      unit: item.unit,
      quantity,
      orderedPieces,
      unitPrice: priceByItem.get(item.id) ?? null,
    }))
    return [{ suki, order, lines, total: estimateTotal(lines) }]
  })
  // Only active suki: an archived suki is here only because they ordered.
  const notOrdered = allSuki.filter((suki) => !orderBySuki.has(suki.id))
  const pahabolCount = ordered.filter(({ order }) => order.pahabol).length

  // Every item on sale, plus any ordered item since taken off sale.
  const totals = new Map<string, ItemTotal>(
    week.prices.map(({ item, unitPrice }) => [item.id, { ...item, unitPrice, quantity: new Decimal(0), pieces: 0 }]),
  )
  for (const { lines } of week.orders) {
    for (const { quantity, orderedPieces, item } of lines) {
      const total = totals.get(item.id) ?? { ...item, unitPrice: null, quantity: new Decimal(0), pieces: 0 }
      totals.set(item.id, {
        ...total,
        quantity: total.quantity.plus(quantity),
        pieces: total.pieces + (orderedPieces ?? 0),
      })
    }
  }
  const itemTotals = [...totals.values()].sort((a, b) => a.name.localeCompare(b.name))

  // The latest weeks, newest first, plus this week if it is older than those.
  const weekOptions = recentWeeks.some((recent) => recent.id === week.id) ? recentWeeks : [...recentWeeks, week]
  const header = (
    <PageHeader
      title="Orders"
      badge={<WeekStatus open={open} />}
      description={`Week of ${formatWeekRange(week.cutoffAt)}. Orders ${open ? 'close' : 'closed'} ${formatManila(week.cutoffAt)} (Manila time).`}
      action={
        <WeekPicker
          basePath="/admin/orders"
          value={week.id}
          weeks={weekOptions.map((option) => ({
            value: option.id,
            label: `${formatWeekRange(option.cutoffAt)}${option.id === recentWeeks[0]?.id ? ' (current)' : ''}`,
          }))}
        />
      }
    />
  )

  if (allSuki.length === 0) {
    return (
      <>
        {header}
        <EmptyState
          icon={<UsersIcon />}
          title="No suki yet"
          description="Add your regular customers and send them their order links. Their orders show here."
          action={
            <Link href="/admin/suki" className={buttonVariants()}>
              Add suki
            </Link>
          }
        />
      </>
    )
  }

  const editHref = (sukiId: string) => `/admin/orders/${week.id}/${sukiId}`
  const ordersHeading = (
    <h2 id="suki-orders" className="font-heading text-base font-semibold">
      Orders <span className="font-normal text-muted-foreground">({ordered.length})</span>
    </h2>
  )

  return (
    <>
      {header}
      <div className="space-y-8">
        <Card>
          <CardContent>
            <dl className="grid gap-6 sm:grid-cols-3">
              <div>
                <dt className="text-muted-foreground">Ordered</dt>
                <dd className="mt-1 text-lg font-semibold">
                  {ordered.length} of {allSuki.length} suki
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Estimated total</dt>
                <dd className="mt-1 text-lg font-semibold tabular-nums">
                  {formatPeso(sumLines(ordered.map(({ total }) => total)))}
                </dd>
                <dd className="text-muted-foreground">from what was ordered</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Pahabol</dt>
                <dd className="mt-1 text-lg font-semibold">{pahabolCount}</dd>
                <dd className="text-muted-foreground">added after the cutoff</dd>
              </div>
            </dl>
          </CardContent>
        </Card>

        <section aria-labelledby="item-totals" className="space-y-3">
          <h2 id="item-totals" className="font-heading text-base font-semibold">
            Totals by item
          </h2>
          {itemTotals.length === 0 ? (
            <p className="rounded-lg border border-dashed bg-card px-4 py-6 text-center text-muted-foreground">
              Nothing is on sale this week.
            </p>
          ) : (
            <ul className="divide-y overflow-hidden rounded-lg border bg-card">
              {itemTotals.map((total) => {
                const none = total.quantity.isZero()
                return (
                  <li key={total.id} className="flex items-center gap-3 px-4 py-3">
                    <ItemThumb name={total.name} photoUrl={photoUrl(total.photoKey)} />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2 font-medium break-words">
                        {total.name}
                        {total.unitPrice === null && <Badge variant="outline">Not on sale</Badge>}
                      </span>
                      {total.pieces > 0 && (
                        <span className="block text-muted-foreground">Includes {formatPieces(total.pieces)} est.</span>
                      )}
                    </span>
                    <span className="text-right whitespace-nowrap tabular-nums">
                      <span className={cn('block font-semibold', none && 'font-normal text-muted-foreground')}>
                        {none ? 'None' : formatQuantity(total.quantity, total.unit)}
                      </span>
                      {!none && total.unitPrice !== null && (
                        <span className="block text-muted-foreground">
                          {formatPeso(lineTotal(total.quantity, total.unitPrice))}
                        </span>
                      )}
                    </span>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        <section aria-labelledby="suki-orders" className="space-y-3">
          {ordered.length === 0 ? (
            <>
              {ordersHeading}
              <p className="rounded-lg border border-dashed bg-card px-4 py-6 text-center text-muted-foreground">
                No orders for this week yet.
              </p>
            </>
          ) : (
            <OrderList
              heading={ordersHeading}
              orders={ordered.map(({ suki, order, lines, total }) => ({
                id: suki.id,
                summary: (
                  <>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2 font-medium break-words">
                        {suki.name}
                        {order.pahabol && <Badge>Pahabol</Badge>}
                        {order.packedAt && <Badge variant="soft">Packed</Badge>}
                        {!suki.active && <Badge variant="outline">Archived</Badge>}
                      </span>
                      <span className="block text-muted-foreground">
                        {lines.length} {lines.length === 1 ? 'item' : 'items'} · Updated {formatManila(order.updatedAt)}
                      </span>
                    </span>
                    <span className="text-right">
                      <span className="block text-muted-foreground">Estimated</span>
                      <span className="block font-semibold tabular-nums">{formatPeso(total)}</span>
                    </span>
                  </>
                ),
                details: (
                  <>
                    <OrderLines lines={lines} className="px-4 py-1" />
                    {order.note && (
                      <div className="flex items-start gap-2 border-t px-4 py-3">
                        <MessageSquareTextIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                        <p className="min-w-0 break-words whitespace-pre-line">
                          <span className="sr-only">Note: </span>
                          {order.note}
                        </p>
                      </div>
                    )}
                    <div className="flex justify-end border-t bg-muted/50 px-4 py-2">
                      <Link href={editHref(suki.id)} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
                        <PencilIcon />
                        Edit order
                        <span className="sr-only">for {suki.name}</span>
                      </Link>
                    </div>
                  </>
                ),
              }))}
            />
          )}
        </section>

        {notOrdered.length > 0 && (
          <section aria-labelledby="no-order" className="space-y-3">
            <h2 id="no-order" className="font-heading text-base font-semibold">
              No order <span className="font-normal text-muted-foreground">({notOrdered.length})</span>
            </h2>
            <ul className="divide-y overflow-hidden rounded-lg border bg-card">
              {notOrdered.map((suki) => (
                <li key={suki.id} className="flex items-center gap-3 px-4 py-2.5">
                  <span className="min-w-0 flex-1 break-words">{suki.name}</span>
                  <Link href={editHref(suki.id)} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
                    <PlusIcon />
                    Add order
                    <span className="sr-only">for {suki.name}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </>
  )
}
