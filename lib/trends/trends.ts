import Decimal from 'decimal.js'
import type { Unit } from '@/generated/prisma/enums'
import { packedQuantity } from '../bills/bills'
import { lineTotal, sumLines, type DecimalValue } from '../core/money'

// Trends across weeks, for the dashboard: each week's sales from its bills, and each item's
// price and availability week to week. Like a bill, none of it is stored: it is worked out
// from the packed amounts and the weeks' prices each time it is shown.

/** The week ranges the dashboard offers: the latest 8 or 12 weeks, or every week. */
export const TREND_RANGES = [
  { value: '8', label: 'Last 8 weeks', weeks: 8 },
  { value: '12', label: 'Last 12 weeks', weeks: 12 },
  { value: 'all', label: 'All weeks', weeks: null },
] as const

export type TrendRange = (typeof TREND_RANGES)[number]['value']

/** The range shown when the URL names none. */
export const DEFAULT_TREND_RANGE: TrendRange = '8'

/** The range in the URL's ?range=: the latest 8 weeks when it is missing or not one of the ranges. */
export function parseTrendRange(value: string | string[] | undefined): TrendRange {
  const text = Array.isArray(value) ? value[0] : value
  return TREND_RANGES.find((range) => range.value === text)?.value ?? DEFAULT_TREND_RANGE
}

/** How many of the latest weeks a range covers. Null: every week. */
export function rangeWeekCount(range: TrendRange): number | null {
  return TREND_RANGES.find((option) => option.value === range)?.weeks ?? null
}

/** An order line as stored. */
export type TrendLine = {
  itemId: string
  quantity: DecimalValue
  /** The packed quantity when it differs from the ordered one; null when packed as ordered, 0 when not available. */
  packedQuantity: DecimalValue | null
}

/** An order as stored, with its bill (made the first time it is marked packed). */
export type TrendOrder = {
  packedAt: Date | null
  bill: { paidAt: Date | null } | null
  lines: readonly TrendLine[]
}

/** A week with its prices and its orders. */
export type TrendWeek = {
  id: string
  cutoffAt: Date
  prices: readonly { itemId: string; unitPrice: DecimalValue }[]
  orders: readonly TrendOrder[]
}

type BilledOrder = TrendOrder & { packedAt: Date; bill: { paidAt: Date | null } }

/** A packed order with its bill. A reopened order keeps its bill but is not billed until packed again. */
function isBilled(order: TrendOrder): order is BilledOrder {
  return order.packedAt !== null && order.bill !== null
}

/** Weeks oldest first, by cutoff. */
function chronological<T extends { cutoffAt: Date }>(weeks: readonly T[]): T[] {
  return [...weeks].sort((a, b) => a.cutoffAt.getTime() - b.cutoffAt.getTime())
}

/**
 * An order's bill total, worked out as computeBill does: each line at its packed quantity ×
 * that week's price, rounded to the centavo, then summed. A line with no price that week,
 * like a free replacement, is ₱0.00, so it adds nothing.
 */
function billTotal(lines: readonly TrendLine[], prices: ReadonlyMap<string, DecimalValue>): Decimal {
  return sumLines(
    lines.flatMap((line) => {
      const price = prices.get(line.itemId)
      return price === undefined ? [] : [lineTotal(packedQuantity(line), price)]
    }),
  )
}

/** One week's sales: the totals of its bills, as on that week's Sales page. */
export type WeekSales = {
  weekId: string
  cutoffAt: Date
  billed: Decimal
  /** Bills marked paid. */
  paid: Decimal
  unpaid: Decimal
  /** Packed orders, one bill each. */
  orders: number
  paidOrders: number
}

/** Each week's sales, oldest week first. Only packed orders are billed. */
export function salesTrend(weeks: readonly TrendWeek[]): WeekSales[] {
  return chronological(weeks).map((week) => {
    const prices = new Map(week.prices.map((price) => [price.itemId, price.unitPrice]))
    const bills = week.orders.filter(isBilled).map((order) => ({
      total: billTotal(order.lines, prices),
      paid: order.bill.paidAt !== null,
    }))
    const paidBills = bills.filter((bill) => bill.paid)
    const billed = sumLines(bills.map((bill) => bill.total))
    const paid = sumLines(paidBills.map((bill) => bill.total))
    return {
      weekId: week.id,
      cutoffAt: week.cutoffAt,
      billed,
      paid,
      unpaid: billed.minus(paid),
      orders: bills.length,
      paidOrders: paidBills.length,
    }
  })
}

export type SalesTotals = Pick<WeekSales, 'billed' | 'paid' | 'unpaid' | 'orders' | 'paidOrders'>

/** The sales of several weeks added up. */
export function totalSales(weeks: readonly WeekSales[]): SalesTotals {
  return {
    billed: sumLines(weeks.map((week) => week.billed)),
    paid: sumLines(weeks.map((week) => week.paid)),
    unpaid: sumLines(weeks.map((week) => week.unpaid)),
    orders: weeks.reduce((count, week) => count + week.orders, 0),
    paidOrders: weeks.reduce((count, week) => count + week.paidOrders, 0),
  }
}

/** An item's price in one week. Null: the item was not on sale that week. */
export type PricePoint = { weekId: string; cutoffAt: Date; price: Decimal | null }

/** An item's price each week, oldest week first, with null for the weeks it was not priced. */
export function priceTrend(weeks: readonly TrendWeek[], itemId: string): PricePoint[] {
  return chronological(weeks).map((week) => {
    const price = week.prices.find((entry) => entry.itemId === itemId)
    return { weekId: week.id, cutoffAt: week.cutoffAt, price: price ? new Decimal(price.unitPrice) : null }
  })
}

export type TrendItem = { id: string; name: string; unit: Unit }

/** How an item did over a range of weeks: its prices, and how often it could be packed. */
export type CropAvailability = {
  item: TrendItem
  /** The latest week of the range that priced the item. Null: not priced in the range. */
  latest: (PricePoint & { price: Decimal }) | null
  /** The latest price minus the one in the week before it that priced the item. Null: priced in fewer than two weeks. */
  change: Decimal | null
  /** Weeks of the range that priced the item, so it was on sale. */
  weeksOffered: number
  /** Weeks in the range. */
  totalWeeks: number
  /** The item's lines on packed orders packed above zero. */
  packedLines: number
  /** The item's lines on packed orders packed at 0: not available. */
  unavailableLines: number
}

/** Each item's prices and availability over the weeks, in the order of `items`. */
export function cropAvailability(weeks: readonly TrendWeek[], items: readonly TrendItem[]): CropAvailability[] {
  const lineCounts = new Map<string, { packed: number; unavailable: number }>()
  for (const week of weeks) {
    for (const order of week.orders.filter(isBilled)) {
      for (const line of order.lines) {
        const counts = lineCounts.get(line.itemId) ?? { packed: 0, unavailable: 0 }
        if (packedQuantity(line).isZero()) counts.unavailable += 1
        else counts.packed += 1
        lineCounts.set(line.itemId, counts)
      }
    }
  }

  return items.map((item) => {
    const priced = priceTrend(weeks, item.id).filter(
      (point): point is PricePoint & { price: Decimal } => point.price !== null,
    )
    const latest = priced.at(-1) ?? null
    const prior = priced.at(-2) ?? null
    const counts = lineCounts.get(item.id)
    return {
      item,
      latest,
      change: latest && prior ? latest.price.minus(prior.price) : null,
      weeksOffered: priced.length,
      totalWeeks: weeks.length,
      packedLines: counts?.packed ?? 0,
      unavailableLines: counts?.unavailable ?? 0,
    }
  })
}

/**
 * The share of an item's lines that were packed, as a whole percent rounded down, so 100%
 * means every line was packed. Null when it was on no packed order.
 */
export function fulfillmentPercent(row: Pick<CropAvailability, 'packedLines' | 'unavailableLines'>): number | null {
  const lines = row.packedLines + row.unavailableLines
  return lines === 0 ? null : Math.floor((row.packedLines * 100) / lines)
}

/** The item the price chart opens on: the first priced in the range, else the first item. Null: no items. */
export function defaultTrendItem(rows: readonly CropAvailability[]): string | null {
  return (rows.find((row) => row.weeksOffered > 0) ?? rows[0])?.item.id ?? null
}
