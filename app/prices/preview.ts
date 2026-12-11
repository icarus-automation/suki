import 'server-only'
import { connection } from 'next/server'
import { prisma } from '@/lib/core/db'
import { pricesPreview, type SharePreview } from '@/lib/share/share'

/** The price page's link preview, for the current week: the latest one. Read on every request. */
export async function currentPricesPreview(): Promise<SharePreview> {
  await connection()
  const week = await prisma.week.findFirst({ orderBy: { cutoffAt: 'desc' }, select: { cutoffAt: true } })
  return pricesPreview(week?.cutoffAt ?? null)
}
