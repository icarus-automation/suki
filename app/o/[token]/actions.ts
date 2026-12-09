'use server'

import { refresh } from 'next/cache'
import { prisma } from '@/lib/db'
import { orderInputSchema, type OrderInput, type SaveOrderResult } from '@/lib/orders'
import { findCurrentWeek, saveOrder } from '@/lib/save-order'
import { isSukiToken } from '@/lib/suki-token'

/**
 * Saves a suki's order for the current week from their order link. There is no
 * sign-in: the link's token identifies the suki. Rejected at and after the cutoff.
 */
export async function saveSukiOrder(token: string, input: OrderInput): Promise<SaveOrderResult> {
  const now = new Date()

  const parsed = orderInputSchema.safeParse(input)
  if (!parsed.success) {
    const noteIssue = parsed.error.issues.find((issue) => issue.path[0] === 'note')
    return { ok: false, error: noteIssue?.message ?? 'Check your order and try again.' }
  }

  const suki = isSukiToken(token)
    ? await prisma.suki.findUnique({ where: { token }, select: { id: true } })
    : null
  if (!suki) return { ok: false, error: 'This order link no longer works. Ask us for your current order link.' }

  // Only the current week, and only if it is still the week the suki's page shows.
  const week = await findCurrentWeek()
  if (!week || week.id !== parsed.data.weekId) {
    refresh()
    return { ok: false, error: 'This week’s order list has changed. Check it and save again.' }
  }

  const result = await saveOrder({ by: 'suki', week, sukiId: suki.id, input: parsed.data, now })
  // Also after a rejection at the cutoff: the page then shows the order read-only.
  refresh()
  return result
}
