'use server'

import { refresh } from 'next/cache'
import { Prisma } from '@/generated/prisma/client'
import { requireOwner } from '@/lib/core/auth'
import { newBillToken } from '@/lib/bills/bill-token'
import { unpricedLines } from '@/lib/bills/bills'
import { prisma } from '@/lib/core/db'
import {
  packedLines,
  packingInputSchema,
  parseReplacementQuantity,
  replacementInputSchema,
  type PackingInput,
  type PackingResult,
  type ReplacementInput,
  type ReplacementResult,
} from '@/lib/packing/packing'
import { weekPrices } from '@/lib/bills/week-bills'
import type { ActionResult } from '../actions'

const ALREADY_PACKED = 'This order is already packed. Reopen it to change it.'

function isNotFound(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025'
}

/**
 * Saves the packed amount of an order's lines. A line packed as ordered stores nothing,
 * so it keeps following the order. With `markPacked`, also marks the order packed, which
 * gives it a bill (made the first time, kept after). Every amount is checked here.
 */
export async function savePacking(orderId: string, input: PackingInput, markPacked: boolean): Promise<PackingResult> {
  await requireOwner()

  const parsed = packingInputSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: 'Check the packed amounts and try again.' }

  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: {
      weekId: true,
      packedAt: true,
      lines: {
        select: {
          itemId: true,
          quantity: true,
          orderedPieces: true,
          packedQuantity: true,
          item: { select: { name: true, unit: true } },
        },
      },
    },
  })
  if (!order) return { ok: false, error: 'This order no longer exists.' }
  if (order.packedAt) return { ok: false, error: ALREADY_PACKED }

  const checked = packedLines(
    parsed.data.quantities,
    order.lines.map((line) => ({ itemId: line.itemId, unit: line.item.unit, quantity: line.quantity })),
  )
  if (!checked.ok) {
    // An item no longer in the order: the order changed since the page was loaded.
    refresh()
    return { ok: false, error: 'Check the highlighted amounts.', problems: checked.problems }
  }

  if (markPacked) {
    // Everything packed above zero needs a price for the bill.
    const newPacked = new Map(checked.lines.map((line) => [line.itemId, line.packedQuantity]))
    const prices = await weekPrices(order.weekId)
    const missing = unpricedLines(
      order.lines.map((line) => ({
        itemId: line.itemId,
        name: line.item.name,
        unit: line.item.unit,
        quantity: line.quantity,
        orderedPieces: line.orderedPieces,
        packedQuantity: newPacked.has(line.itemId) ? (newPacked.get(line.itemId) ?? null) : line.packedQuantity,
        unitPrice: prices.get(line.itemId) ?? null,
      })),
    )
    if (missing.length > 0) {
      return {
        ok: false,
        error: `${missing.map((line) => line.name).join(', ')} ${missing.length === 1 ? 'has' : 'have'} no price this week. Add ${missing.length === 1 ? 'a price' : 'prices'} on the week’s prices page, or pack ${missing.length === 1 ? 'it' : 'them'} as 0, before you mark the order packed.`,
      }
    }
  }

  try {
    // Amounts go to Postgres as decimal strings, never as JS numbers.
    await prisma.$transaction([
      ...checked.lines.map((line) =>
        prisma.orderLine.updateMany({
          where: { orderId, itemId: line.itemId, order: { packedAt: null } },
          data: { packedQuantity: line.packedQuantity?.toFixed(3) ?? null },
        }),
      ),
      ...(markPacked
        ? [
            prisma.order.update({
              // Fails, undoing the amounts too, if the order was packed meanwhile.
              where: { id: orderId, packedAt: null },
              data: {
                packedAt: new Date(),
                bill: { upsert: { create: { token: newBillToken() }, update: {} } },
              },
            }),
          ]
        : []),
    ])
  } catch (error) {
    if (isNotFound(error)) return { ok: false, error: ALREADY_PACKED }
    throw error
  }

  refresh()
  return { ok: true }
}

/**
 * Takes an order back to packing, so its amounts and replacements can change. Its bill
 * and link stay; the bill shows again once the order is packed again. A bill marked paid
 * must be marked unpaid first, so a paid amount never changes.
 */
export async function reopenOrder(orderId: string): Promise<ActionResult> {
  await requireOwner()

  const { count } = await prisma.order.updateMany({
    where: {
      id: orderId,
      packedAt: { not: null },
      OR: [{ bill: { is: null } }, { bill: { is: { paidAt: null } } }],
    },
    data: { packedAt: null },
  })
  if (count === 0) {
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      select: { packedAt: true, bill: { select: { paidAt: true } } },
    })
    if (!order) return { ok: false, error: 'This order no longer exists.' }
    if (order.packedAt && order.bill?.paidAt) {
      return { ok: false, error: 'This bill is marked paid. Mark it unpaid on the Bills page first.' }
    }
    // Already reopened: nothing to do.
  }

  refresh()
  return { ok: true }
}

/**
 * Adds a replacement line to an order: an item given free (₱0.00 on the bill) in place of
 * one that could not be had, with a short note for the suki. Only while the order is not packed.
 */
export async function addReplacement(orderId: string, input: ReplacementInput): Promise<ReplacementResult> {
  await requireOwner()

  const parsed = replacementInputSchema.safeParse(input)
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    const field = issue?.path[0]
    return {
      ok: false,
      error: issue?.message ?? 'Check the replacement and try again.',
      field: field === 'itemId' || field === 'quantity' || field === 'note' ? field : undefined,
    }
  }
  const { itemId, quantity, note } = parsed.data

  const [order, item] = await Promise.all([
    prisma.order.findUnique({ where: { id: orderId }, select: { packedAt: true } }),
    prisma.item.findUnique({ where: { id: itemId }, select: { unit: true } }),
  ])
  if (!order) return { ok: false, error: 'This order no longer exists.' }
  if (order.packedAt) return { ok: false, error: ALREADY_PACKED }
  if (!item) return { ok: false, error: 'Choose an item.', field: 'itemId' }

  const amount = parseReplacementQuantity(quantity, item.unit)
  if (!amount.ok) return { ok: false, error: amount.error, field: 'quantity' }

  await prisma.replacementLine.create({
    data: { orderId, itemId, quantity: amount.quantity.toFixed(3), note },
  })

  refresh()
  return { ok: true }
}

/** Removes a replacement line, while its order is not packed. */
export async function removeReplacement(replacementId: string): Promise<ActionResult> {
  await requireOwner()

  const { count } = await prisma.replacementLine.deleteMany({
    where: { id: replacementId, order: { packedAt: null } },
  })
  if (count === 0) {
    const replacement = await prisma.replacementLine.findUnique({ where: { id: replacementId }, select: { id: true } })
    // Gone already is fine; still there means the order was packed meanwhile.
    if (replacement) return { ok: false, error: ALREADY_PACKED }
  }

  refresh()
  return { ok: true }
}
