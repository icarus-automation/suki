import { describe, expect, it } from 'vitest'
import {
  cropAvailability,
  defaultTrendItem,
  fulfillmentPercent,
  parseTrendRange,
  priceTrend,
  rangeWeekCount,
  salesTrend,
  totalSales,
  type TrendItem,
  type TrendLine,
  type TrendOrder,
  type TrendWeek,
} from './trends'
import { computeBill } from '../bills/bills'

const PAID = new Date('2026-12-14T02:00:00.000Z')
const PACKED = new Date('2026-12-13T02:00:00.000Z')

function line(itemId: string, quantity: string, packedQuantity: string | null = null): TrendLine {
  return { itemId, quantity, packedQuantity }
}

/** A packed order with its bill, unpaid unless `paid`. */
function packed(lines: TrendLine[], paid = false): TrendOrder {
  return { packedAt: PACKED, bill: { paidAt: paid ? PAID : null }, lines }
}

/** A week whose cutoff is the Saturday `day` of December 2026, 4:00 PM Manila. */
function week(
  id: string,
  day: number,
  prices: Record<string, string>,
  orders: TrendOrder[] = [],
  month = 12,
): TrendWeek {
  return {
    id,
    cutoffAt: new Date(Date.UTC(2026, month - 1, day, 8)),
    prices: Object.entries(prices).map(([itemId, unitPrice]) => ({ itemId, unitPrice })),
    orders,
  }
}

const tomato: TrendItem = { id: 'tomato', name: 'Tomato', unit: 'kg' }
const eggs: TrendItem = { id: 'eggs', name: 'Eggs', unit: 'tray' }
const okra: TrendItem = { id: 'okra', name: 'Okra', unit: 'kg' }

describe('parseTrendRange', () => {
  it('reads the ranges the dashboard offers', () => {
    expect(parseTrendRange('8')).toBe('8')
    expect(parseTrendRange('12')).toBe('12')
    expect(parseTrendRange('all')).toBe('all')
  })

  it('falls back to the latest 8 weeks', () => {
    expect(parseTrendRange(undefined)).toBe('8')
    expect(parseTrendRange('')).toBe('8')
    expect(parseTrendRange('52')).toBe('8')
    expect(parseTrendRange(['12', 'all'])).toBe('12')
  })

  it('counts the weeks of each range', () => {
    expect(rangeWeekCount('8')).toBe(8)
    expect(rangeWeekCount('12')).toBe(12)
    expect(rangeWeekCount('all')).toBeNull()
  })
})

describe('salesTrend', () => {
  it('lists weeks oldest first, whatever order they arrive in', () => {
    const weeks = [week('w3', 19, {}), week('w1', 5, {}), week('w2', 12, {})]
    expect(salesTrend(weeks).map((point) => point.weekId)).toEqual(['w1', 'w2', 'w3'])
  })

  it('orders weeks across a year end by their cutoff', () => {
    const weeks = [week('jan', 2, {}, [], 13), week('dec', 26, {})]
    expect(salesTrend(weeks).map((point) => point.weekId)).toEqual(['dec', 'jan'])
  })

  it('bills each line at its packed quantity, rounded to the centavo, then adds them', () => {
    const [point] = salesTrend([
      week('w1', 12, { tomato: '37.50', okra: '22.50' }, [
        packed([line('tomato', '2', '1.25'), line('okra', '0.25')]), // 46.875 → 46.88, 5.625 → 5.63
      ]),
    ])
    // Rounding the unrounded sum (52.50) would not match the bill the suki sees.
    expect(point.billed.toFixed(2)).toBe('52.51')
  })

  it('matches the bill computeBill works out', () => {
    const lines = [line('tomato', '2', '1.255'), line('okra', '0.75'), line('eggs', '1', '0')]
    const prices = { tomato: '37.50', okra: '22.50', eggs: '210.00' }
    const bill = computeBill(
      lines.map((l) => ({
        ...l,
        name: l.itemId,
        unit: 'kg' as const,
        orderedPieces: null,
        unitPrice: prices[l.itemId as keyof typeof prices],
      })),
    )
    const [point] = salesTrend([week('w1', 12, prices, [packed(lines)])])
    expect(point.billed.toFixed(2)).toBe(bill.total.toFixed(2))
  })

  it('splits each week into paid and unpaid bills', () => {
    const [point] = salesTrend([
      week('w1', 12, { tomato: '80.00', eggs: '210.00' }, [
        packed([line('tomato', '1')], true), // 80.00 paid
        packed([line('eggs', '2')], true), // 420.00 paid
        packed([line('tomato', '0.5')]), // 40.00 unpaid
      ]),
    ])
    expect(point.billed.toFixed(2)).toBe('540.00')
    expect(point.paid.toFixed(2)).toBe('500.00')
    expect(point.unpaid.toFixed(2)).toBe('40.00')
    expect(point.orders).toBe(3)
    expect(point.paidOrders).toBe(2)
  })

  it('leaves out orders not packed, including reopened ones that keep their bill', () => {
    const [point] = salesTrend([
      week('w1', 12, { tomato: '80.00' }, [
        packed([line('tomato', '1')]),
        { packedAt: null, bill: null, lines: [line('tomato', '5')] }, // still to pack
        { packedAt: null, bill: { paidAt: null }, lines: [line('tomato', '3')] }, // reopened
      ]),
    ])
    expect(point.billed.toFixed(2)).toBe('80.00')
    expect(point.orders).toBe(1)
  })

  it('bills a line packed at 0 (not available) as ₱0.00', () => {
    const [point] = salesTrend([
      week('w1', 12, { tomato: '80.00', eggs: '210.00' }, [packed([line('tomato', '2', '0'), line('eggs', '1')])]),
    ])
    expect(point.billed.toFixed(2)).toBe('210.00')
    expect(point.orders).toBe(1)
  })

  it('bills a line with no price that week as ₱0.00', () => {
    const [point] = salesTrend([week('w1', 12, { eggs: '210.00' }, [packed([line('tomato', '1'), line('eggs', '1')])])])
    expect(point.billed.toFixed(2)).toBe('210.00')
  })

  it('shows a week with no packed orders as zero', () => {
    const [point] = salesTrend([week('w1', 12, { tomato: '80.00' })])
    expect(point).toMatchObject({ orders: 0, paidOrders: 0 })
    expect(point.billed.toFixed(2)).toBe('0.00')
    expect(point.paid.toFixed(2)).toBe('0.00')
    expect(point.unpaid.toFixed(2)).toBe('0.00')
  })
})

describe('totalSales', () => {
  it('adds up the weeks', () => {
    const totals = totalSales(
      salesTrend([
        week('w1', 5, { tomato: '80.00' }, [packed([line('tomato', '1')], true)]),
        week('w2', 12, { tomato: '90.00' }, [packed([line('tomato', '1')]), packed([line('tomato', '0.5')], true)]),
      ]),
    )
    expect(totals.billed.toFixed(2)).toBe('215.00')
    expect(totals.paid.toFixed(2)).toBe('125.00')
    expect(totals.unpaid.toFixed(2)).toBe('90.00')
    expect(totals.orders).toBe(3)
    expect(totals.paidOrders).toBe(2)
  })

  it('is zero for no weeks', () => {
    const totals = totalSales([])
    expect(totals.billed.toFixed(2)).toBe('0.00')
    expect(totals.orders).toBe(0)
  })
})

describe('priceTrend', () => {
  it('gives the price each week, oldest first, with a gap where the item was not priced', () => {
    const points = priceTrend(
      [week('w3', 19, { tomato: '85.50' }), week('w1', 5, { tomato: '80.00' }), week('w2', 12, { eggs: '210.00' })],
      'tomato',
    )
    expect(points.map((point) => [point.weekId, point.price?.toFixed(2) ?? null])).toEqual([
      ['w1', '80.00'],
      ['w2', null],
      ['w3', '85.50'],
    ])
  })

  it('is all gaps for an item never priced', () => {
    expect(priceTrend([week('w1', 5, {}), week('w2', 12, {})], 'tomato').map((point) => point.price)).toEqual([
      null,
      null,
    ])
  })
})

describe('cropAvailability', () => {
  const weeks = [
    week('w1', 5, { tomato: '80.00', eggs: '210.00' }, [
      packed([line('tomato', '1'), line('eggs', '1')]),
      packed([line('tomato', '2', '0')]), // tomato not available
    ]),
    week('w2', 12, { eggs: '210.00' }), // no tomato this week
    week('w3', 19, { tomato: '75.25', eggs: '210.00' }, [
      packed([line('tomato', '1', '0.65'), line('eggs', '2', '0')], true), // eggs not available
      { packedAt: null, bill: null, lines: [line('tomato', '3', '0')] }, // still to pack: not counted
    ]),
  ]

  it('gives the latest price and its change from the week before it that priced the item', () => {
    const [row] = cropAvailability(weeks, [tomato])
    expect(row.latest?.weekId).toBe('w3')
    expect(row.latest?.price.toFixed(2)).toBe('75.25')
    // Against w1, skipping w2, which did not price it.
    expect(row.change?.toFixed(2)).toBe('-4.75')
  })

  it('shows no change for an unchanged price', () => {
    const [row] = cropAvailability(weeks, [eggs])
    expect(row.change?.toFixed(2)).toBe('0.00')
  })

  it('counts the weeks offered out of the weeks in the range', () => {
    const [tomatoRow, eggsRow] = cropAvailability(weeks, [tomato, eggs])
    expect([tomatoRow.weeksOffered, tomatoRow.totalWeeks]).toEqual([2, 3])
    expect([eggsRow.weeksOffered, eggsRow.totalWeeks]).toEqual([3, 3])
  })

  it('counts lines packed above zero against lines packed at 0, on packed orders only', () => {
    const [tomatoRow, eggsRow] = cropAvailability(weeks, [tomato, eggs])
    // Packed as ordered, and weighed at 0.65 kg; one not available. The order still to pack is left out.
    expect([tomatoRow.packedLines, tomatoRow.unavailableLines]).toEqual([2, 1])
    expect([eggsRow.packedLines, eggsRow.unavailableLines]).toEqual([1, 1])
  })

  it('has no price or change for an item not priced in the range', () => {
    const [row] = cropAvailability(weeks, [okra])
    expect(row).toMatchObject({ latest: null, change: null, weeksOffered: 0, totalWeeks: 3 })
    expect([row.packedLines, row.unavailableLines]).toEqual([0, 0])
  })

  it('has no change for an item priced in one week only', () => {
    const [row] = cropAvailability([week('w1', 5, { okra: '60.00' }), week('w2', 12, {})], [okra])
    expect(row.latest?.price.toFixed(2)).toBe('60.00')
    expect(row.change).toBeNull()
  })

  it('keeps the order of the items', () => {
    expect(cropAvailability(weeks, [tomato, okra, eggs]).map((row) => row.item.id)).toEqual(['tomato', 'okra', 'eggs'])
  })

  it('works for no weeks', () => {
    const [row] = cropAvailability([], [tomato])
    expect(row).toMatchObject({ latest: null, change: null, weeksOffered: 0, totalWeeks: 0 })
  })
})

describe('fulfillmentPercent', () => {
  it('is the share of lines packed above zero', () => {
    expect(fulfillmentPercent({ packedLines: 3, unavailableLines: 1 })).toBe(75)
    expect(fulfillmentPercent({ packedLines: 4, unavailableLines: 0 })).toBe(100)
    expect(fulfillmentPercent({ packedLines: 0, unavailableLines: 2 })).toBe(0)
  })

  it('rounds down, so 100% means every line was packed', () => {
    expect(fulfillmentPercent({ packedLines: 199, unavailableLines: 1 })).toBe(99)
    expect(fulfillmentPercent({ packedLines: 2, unavailableLines: 1 })).toBe(66)
  })

  it('is null with no lines, never NaN', () => {
    expect(fulfillmentPercent({ packedLines: 0, unavailableLines: 0 })).toBeNull()
  })
})

describe('defaultTrendItem', () => {
  it('is the first item priced in the range', () => {
    const rows = cropAvailability([week('w1', 5, { tomato: '80.00' })], [eggs, okra, tomato])
    expect(defaultTrendItem(rows)).toBe('tomato')
  })

  it('is the first item when none is priced', () => {
    expect(defaultTrendItem(cropAvailability([week('w1', 5, {})], [eggs, okra]))).toBe('eggs')
  })

  it('is null with no items', () => {
    expect(defaultTrendItem([])).toBeNull()
  })
})
