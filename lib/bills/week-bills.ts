import 'server-only'
import type { Prisma } from '@/generated/prisma/client'
import { computeBill, type BillAmounts, type BillLineSource } from './bills'
import { prisma } from '../core/db'
import type { DecimalValue } from '../core/money'

const item = { select: { id: true, name: true, unit: true, photoKey: true } } as const

/** An order as billing needs it: its lines with packed amounts, its replacements and its bill. */
export const orderForBill = {
  id: true,
  weekId: true,
  note: true,
  pahabol: true,
  packedAt: true,
  suki: { select: { id: true, name: true } },
  bill: { select: { id: true, token: true, paidAt: true } },
  lines: {
    orderBy: { item: { name: 'asc' } },
    select: { quantity: true, orderedPieces: true, packedQuantity: true, item },
  },
  replacements: {
    orderBy: { createdAt: 'asc' },
    select: { id: true, quantity: true, note: true, item },
  },
} satisfies Prisma.OrderSelect

export type OrderForBill = Prisma.OrderGetPayload<{ select: typeof orderForBill }>

/** The order's lines with that week's price for each item (`prices`: price by item id). */
export function billLineSources(order: OrderForBill, prices: ReadonlyMap<string, DecimalValue>): BillLineSource[] {
  return order.lines.map(({ quantity, orderedPieces, packedQuantity, item }) => ({
    itemId: item.id,
    name: item.name,
    unit: item.unit,
    quantity,
    orderedPieces,
    packedQuantity,
    unitPrice: prices.get(item.id) ?? null,
  }))
}

/** The bill amounts of an order, from its packed amounts and the week's prices. */
export function billFor(order: OrderForBill, prices: ReadonlyMap<string, DecimalValue>): BillAmounts {
  return computeBill(
    billLineSources(order, prices),
    order.replacements.map(({ id, quantity, note, item }) => ({
      id,
      name: item.name,
      unit: item.unit,
      quantity,
      note,
    })),
  )
}

/** A week's prices by item id. */
export async function weekPrices(weekId: string): Promise<Map<string, Prisma.Decimal>> {
  const prices = await prisma.weekPrice.findMany({ where: { weekId }, select: { itemId: true, unitPrice: true } })
  return new Map(prices.map((price) => [price.itemId, price.unitPrice]))
}

export type WeekBill = {
  order: OrderForBill
  bill: NonNullable<OrderForBill['bill']>
  amounts: BillAmounts
}

/**
 * Every bill of a week: one per packed order, sorted by suki name, and how many orders
 * are still to pack. The Bills and Sales pages both read this, so their totals agree.
 * Null if the week does not exist. The caller has already checked for the owner.
 */
export async function getWeekBills(weekId: string) {
  const [week, prices] = await Promise.all([
    prisma.week.findUnique({
      where: { id: weekId },
      select: {
        id: true,
        cutoffAt: true,
        orders: { orderBy: { suki: { name: 'asc' } }, select: orderForBill },
      },
    }),
    weekPrices(weekId),
  ])
  if (!week) return null

  const bills: WeekBill[] = week.orders.flatMap((order) =>
    order.packedAt && order.bill ? [{ order, bill: order.bill, amounts: billFor(order, prices) }] : [],
  )
  return { week, bills, toPack: week.orders.length - bills.length }
}
