'use server'

import { refresh } from 'next/cache'
import { requireOwner } from '@/lib/core/auth'
import { prisma } from '@/lib/core/db'
import type { ActionResult } from '../actions'

/** Marks a bill paid, recording when. Only a packed order's bill can be paid. */
export async function markBillPaid(billId: string): Promise<ActionResult> {
  await requireOwner()

  const { count } = await prisma.bill.updateMany({
    where: { id: billId, paidAt: null, order: { packedAt: { not: null } } },
    data: { paidAt: new Date() },
  })
  if (count === 0) {
    const bill = await prisma.bill.findUnique({
      where: { id: billId },
      select: { paidAt: true, order: { select: { packedAt: true } } },
    })
    if (!bill) return { ok: false, error: 'This bill no longer exists.' }
    if (!bill.paidAt && !bill.order.packedAt) {
      return { ok: false, error: 'This order was reopened. Mark it packed again first.' }
    }
    // Already paid: nothing to do.
  }

  refresh()
  return { ok: true }
}

/** Takes back a paid mark: the bill is unpaid again. */
export async function markBillUnpaid(billId: string): Promise<ActionResult> {
  await requireOwner()

  const { count } = await prisma.bill.updateMany({ where: { id: billId }, data: { paidAt: null } })
  if (count === 0) return { ok: false, error: 'This bill no longer exists.' }

  refresh()
  return { ok: true }
}
