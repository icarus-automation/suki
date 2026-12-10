import Link from 'next/link'
import { notFound } from 'next/navigation'
import { TruckIcon } from 'lucide-react'
import type { Prisma } from '@/generated/prisma/client'
import type { Unit } from '@/generated/prisma/enums'
import { CopyButton } from '@/components/copy-button'
import { EmptyState } from '@/components/empty-state'
import { ItemThumb } from '@/components/item-thumb'
import { buttonVariants } from '@/components/ui/button'
import { prisma } from '@/lib/core/db'
import { formatQuantity } from '@/lib/core/quantity'
import { formatPieces } from '@/lib/items/pieces'
import { photoUrl } from '@/lib/core/r2'
import { supplierList, supplierText, type SupplierSource } from '@/lib/supplier/supplier'
import { formatWeekRange } from '@/lib/core/time'
import { WeekHeader } from '../week-pages'

const item = { select: { id: true, name: true, unit: true, photoKey: true } } as const

function toSource({
  quantity,
  orderedPieces,
  item,
}: {
  quantity: Prisma.Decimal
  orderedPieces?: number | null
  item: { id: string; name: string; unit: Unit }
}): SupplierSource {
  return { itemId: item.id, name: item.name, unit: item.unit, quantity, orderedPieces }
}

/**
 * What to buy for one week: the total of each item across every order, pahabol ones
 * included, plus replacement lines. The caller has already checked for the owner.
 */
export async function SupplierList({ weekId }: { weekId: string }) {
  const week = await prisma.week.findUnique({
    where: { id: weekId },
    select: {
      id: true,
      cutoffAt: true,
      orders: {
        select: {
          pahabol: true,
          lines: { select: { quantity: true, orderedPieces: true, item } },
          replacements: { select: { quantity: true, item } },
        },
      },
    },
  })
  if (!week) notFound()

  const list = supplierList(
    week.orders.flatMap((order) => order.lines.map(toSource)),
    week.orders.flatMap((order) => order.replacements.map(toSource)),
  )
  const photoKeys = new Map(
    week.orders.flatMap((order) => [...order.lines, ...order.replacements].map((line) => [line.item.id, line.item.photoKey])),
  )
  const orderCount = week.orders.length
  const pahabolCount = week.orders.filter((order) => order.pahabol).length

  const header = (
    <WeekHeader
      title="Supplier list"
      week={week}
      basePath="/admin/supplier"
      description={
        orderCount === 0
          ? `Week of ${formatWeekRange(week.cutoffAt)}.`
          : `Week of ${formatWeekRange(week.cutoffAt)}. What to buy for ${orderCount} ${orderCount === 1 ? 'order' : 'orders'}${pahabolCount > 0 ? `, including ${pahabolCount} pahabol ${pahabolCount === 1 ? 'order' : 'orders'}` : ''}.`
      }
    />
  )

  if (list.length === 0) {
    return (
      <>
        {header}
        <EmptyState
          icon={<TruckIcon />}
          title="Nothing to buy yet"
          description="Once your suki order, each item’s total appears here for your supplier."
          action={
            <Link href={`/admin/orders/${week.id}`} className={buttonVariants()}>
              Go to Orders
            </Link>
          }
        />
      </>
    )
  }

  return (
    <>
      {header}
      <section aria-labelledby="supplier-items" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="supplier-items" className="font-heading text-base font-semibold">
            Items <span className="font-normal text-muted-foreground">({list.length})</span>
          </h2>
          <CopyButton text={supplierText(list)} size="default" copiedMessage="Supplier list copied">
            Copy as text
          </CopyButton>
        </div>
        <ul className="divide-y overflow-hidden rounded-lg border bg-card">
          {list.map((line) => (
            <li key={line.itemId} className="flex items-center gap-3 px-4 py-3">
              <ItemThumb name={line.name} photoUrl={photoUrl(photoKeys.get(line.itemId) ?? null)} />
              <div className="min-w-0 flex-1">
                <p className="font-medium break-words">{line.name}</p>
                {line.pieces > 0 && <p className="text-muted-foreground">Includes {formatPieces(line.pieces)} est.</p>}
                {!line.replacement.isZero() && (
                  <p className="text-muted-foreground">
                    Includes {formatQuantity(line.replacement, line.unit)} for replacements
                  </p>
                )}
              </div>
              <span className="text-base font-semibold whitespace-nowrap tabular-nums">
                {formatQuantity(line.total, line.unit)}
              </span>
            </li>
          ))}
        </ul>
        <p className="px-1 text-muted-foreground">
          These totals follow what was ordered, not what was packed.
          {list.some((line) => line.pieces > 0) && ' Items ordered by the piece count at their estimated weight.'} Copy
          as text puts one item on each line for Messenger.
        </p>
      </section>
    </>
  )
}
