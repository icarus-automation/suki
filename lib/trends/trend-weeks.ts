import 'server-only'
import { prisma } from '../core/db'
import { rangeWeekCount, type TrendItem, type TrendRange, type TrendWeek } from './trends'

/**
 * What the dashboard reads for a range: its weeks (the latest ones, newest first) with their
 * prices and billed orders, and the active items by name. The caller has already checked
 * for the owner.
 */
export async function getTrendData(range: TrendRange): Promise<{ weeks: TrendWeek[]; items: TrendItem[] }> {
  const [weeks, items] = await Promise.all([
    prisma.week.findMany({
      orderBy: { cutoffAt: 'desc' },
      take: rangeWeekCount(range) ?? undefined,
      select: {
        id: true,
        cutoffAt: true,
        prices: { select: { itemId: true, unitPrice: true } },
        orders: {
          // Billed orders only, as on the Bills and Sales pages: packed, with their bill.
          where: { packedAt: { not: null }, bill: { isNot: null } },
          select: {
            packedAt: true,
            bill: { select: { paidAt: true } },
            lines: { select: { itemId: true, quantity: true, packedQuantity: true } },
          },
        },
      },
    }),
    prisma.item.findMany({ where: { active: true }, orderBy: { name: 'asc' }, select: { id: true, name: true, unit: true } }),
  ])
  return { weeks, items }
}
