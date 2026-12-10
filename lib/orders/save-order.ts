import 'server-only'
import { Prisma } from '@/generated/prisma/client'
import { prisma } from '../core/db'
import { orderLines, sameAmount, savePolicy, type OrderEditor, type OrderItem, type SaveOrderResult } from './orders'
import { formatManila } from '../core/time'

/** A week as saving an order needs it: its cutoff, and the unit (and grams per piece) of each item on sale. */
export const weekForOrder = {
  id: true,
  cutoffAt: true,
  prices: { select: { itemId: true, item: { select: { unit: true, gramsPerPiece: true } } } },
} satisfies Prisma.WeekSelect

export type WeekForOrder = Prisma.WeekGetPayload<{ select: typeof weekForOrder }>

/** The current week: the one with the latest cutoff, as on /prices. */
export function findCurrentWeek(): Promise<WeekForOrder | null> {
  return prisma.week.findFirst({ orderBy: { cutoffAt: 'desc' }, select: weekForOrder })
}

/** Why a packed order cannot be saved, worded for whoever tried. */
const PACKED_ERROR: Record<OrderEditor, string> = {
  suki: 'Your order is already packed. Message us if you need to change it.',
  owner: 'This order is packed. Reopen it on the Packing page to change it.',
}

/**
 * Saves a suki's order for `week` from the order form, replacing its lines and note.
 * Saving with nothing ordered removes the order. Whether `by` may save at `now`, and
 * every quantity, is checked here, on the server, whatever the form already checked.
 * A packed order cannot be changed until the owner reopens it. A line whose quantity
 * is unchanged keeps the amount the owner already packed for it. A line ordered by the
 * piece stores the estimated kg at the item's grams per piece as of this save.
 */
export async function saveOrder({
  by,
  week,
  sukiId,
  input,
  now,
}: {
  by: OrderEditor
  week: WeekForOrder
  sukiId: string
  input: { quantities: Record<string, string>; byPiece?: readonly string[]; note: string | null }
  now: Date
}): Promise<SaveOrderResult> {
  const policy = savePolicy(by, week, now)
  if (!policy.allowed) {
    return { ok: false, error: `Orders closed ${formatManila(week.cutoffAt)} (Manila time).` }
  }

  const items = new Map<string, OrderItem>(
    week.prices.map(({ itemId, item }) => [itemId, { unit: item.unit, gramsPerPiece: item.gramsPerPiece ?? null }]),
  )
  const checked = orderLines(input.quantities, items, input.byPiece)
  if (!checked.ok) return { ok: false, error: 'Check the highlighted amounts.', problems: checked.problems }

  const existing = await prisma.order.findUnique({
    where: { weekId_sukiId: { weekId: week.id, sukiId } },
    select: {
      packedAt: true,
      lines: { select: { itemId: true, quantity: true, orderedPieces: true, packedQuantity: true } },
    },
  })
  if (existing?.packedAt) return { ok: false, error: PACKED_ERROR[by] }

  if (checked.lines.length === 0) {
    // Never a packed order, even one packed since the check above.
    await prisma.order.deleteMany({ where: { weekId: week.id, sukiId, packedAt: null } })
    return { ok: true, removed: true }
  }

  // Quantities go to Postgres as decimal strings, never as JS numbers. A changed quantity
  // drops the packed amount, so the line is packed as newly ordered.
  const before = new Map(existing?.lines.map((line) => [line.itemId, line]))
  const lines = checked.lines.map((line) => {
    const previous = before.get(line.itemId)
    const packedQuantity =
      previous?.packedQuantity != null &&
      sameAmount({ quantity: previous.quantity.toString(), orderedPieces: previous.orderedPieces }, line)
        ? previous.packedQuantity.toFixed(3)
        : null
    return {
      itemId: line.itemId,
      quantity: line.quantity.toFixed(3),
      orderedPieces: line.orderedPieces,
      packedQuantity,
    }
  })
  const write = () =>
    prisma.order.upsert({
      where: { weekId_sukiId: { weekId: week.id, sukiId } },
      create: { weekId: week.id, sukiId, note: input.note, pahabol: policy.pahabol, lines: { create: lines } },
      // pahabol is set, never cleared: a late order stays marked late.
      update: {
        note: input.note,
        ...(policy.pahabol && { pahabol: true }),
        lines: { deleteMany: {}, create: lines },
      },
    })

  try {
    await write()
  } catch (error) {
    // Two first saves at once: the other one created the order, so this one updates it.
    if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')) throw error
    await write()
  }
  return { ok: true, removed: false }
}
