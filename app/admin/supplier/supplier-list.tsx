import Link from 'next/link'
import { notFound } from 'next/navigation'
import { TruckIcon } from 'lucide-react'
import type { Prisma } from '@/generated/prisma/client'
import type { Unit } from '@/generated/prisma/enums'
import { EmptyState } from '@/components/empty-state'
import { buttonVariants } from '@/components/ui/button'
import { prisma } from '@/lib/core/db'
import { photoUrl } from '@/lib/core/r2'
import { supplierList, type SupplierSource } from '@/lib/supplier/supplier'
import { formatWeekRange } from '@/lib/core/time'
import { WeekHeader } from '../week-pages'
import { SupplierItems } from './supplier-items'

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
 * included, plus replacement lines, with a pahabol buffer on top that the owner types in
 * (kept in her browser). The caller has already checked for the owner.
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
      <SupplierItems
        weekId={week.id}
        items={list.map((line) => ({
          itemId: line.itemId,
          name: line.name,
          unit: line.unit,
          quantity: line.quantity.toString(),
          replacement: line.replacement.toString(),
          pieces: line.pieces,
          photoUrl: photoUrl(photoKeys.get(line.itemId) ?? null),
        }))}
      />
    </>
  )
}
