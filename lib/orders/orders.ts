import Decimal from 'decimal.js'
import { z } from 'zod'
import type { Unit } from '@/generated/prisma/enums'
import { lineTotal, sumLines, type DecimalValue } from '../core/money'
import { parseQuantity } from '../core/quantity'
import { isOrderingOpen } from '../core/time'
import { estimateKg, pieceGrams } from '../items/pieces'

// Rules for a weekly order, shared by the order form and the server actions that save it.

export const ORDER_NOTE_MAX = 500

/**
 * What the order form sends: the week it shows, a quantity per item id (as typed), the
 * items whose quantity is a number of pieces (kg items ordered by the piece), and a note.
 */
export const orderInputSchema = z.object({
  weekId: z.string().min(1).max(64),
  quantities: z
    .record(z.string().min(1).max(64), z.string().max(20))
    .refine((quantities) => Object.keys(quantities).length <= 500),
  byPiece: z.array(z.string().min(1).max(64)).max(500).default([]),
  note: z
    .string()
    .trim()
    .max(ORDER_NOTE_MAX, `Keep the note under ${ORDER_NOTE_MAX} characters.`)
    .transform((note) => note || null),
})

export type OrderInput = z.input<typeof orderInputSchema>

export type SaveOrderResult =
  | { ok: true; removed: boolean }
  /** problems: what is wrong with each item's quantity, by item id. */
  | { ok: false; error: string; problems?: Record<string, string> }

/** Who saves an order: the suki through their link, or the owner from admin. */
export type OrderEditor = 'suki' | 'owner'

export type SavePolicy = { allowed: true; pahabol: boolean } | { allowed: false }

/**
 * Whether `by` may save an order for `week` at `now`. Suki may only before the
 * cutoff. The owner may at any time, and a save after the cutoff makes the order
 * pahabol (late). An order already marked pahabol stays so.
 */
export function savePolicy(by: OrderEditor, week: { cutoffAt: Date }, now: Date): SavePolicy {
  const open = isOrderingOpen(week, now)
  if (by === 'suki') return open ? { allowed: true, pahabol: false } : { allowed: false }
  return { allowed: true, pahabol: !open }
}

/** An item on sale, as ordering it needs: its unit, and its grams per piece if set. */
export type OrderItem = { unit: Unit; gramsPerPiece: number | null }

/**
 * How much of an item is ordered: `quantity` in the item's unit, which for a kg item
 * ordered by the piece is the estimated kg of `orderedPieces` (null otherwise).
 */
export type OrderAmount = { quantity: Decimal; orderedPieces: number | null }

export type OrderLineInput = OrderAmount & { itemId: string }

export type ParsedOrderAmount = { ok: true; amount: OrderAmount } | { ok: false; error: string }

export const NOT_BY_PIECE = 'This item is now ordered by the kilo only. Switch to kg.'

/**
 * Reads one item's amount as typed. Blank or zero is nothing ordered. In the item's unit,
 * it follows the unit's steps. `byPiece`, it is a whole number of pieces, and only a kg
 * item with grams per piece can be ordered so; it stands for their estimated kg.
 */
export function parseOrderAmount(text: string, item: OrderItem, byPiece: boolean): ParsedOrderAmount {
  if (!byPiece) {
    const parsed = parseQuantity(text, item.unit)
    return parsed.ok ? { ok: true, amount: { quantity: parsed.quantity, orderedPieces: null } } : parsed
  }
  const pieces = parseQuantity(text, 'piece')
  if (!pieces.ok) return pieces
  if (pieces.quantity.isZero()) return { ok: true, amount: { quantity: new Decimal(0), orderedPieces: null } }
  const grams = pieceGrams(item)
  if (grams === null) return { ok: false, error: NOT_BY_PIECE }
  return { ok: true, amount: { quantity: estimateKg(pieces.quantity, grams), orderedPieces: pieces.quantity.toNumber() } }
}

// Blank, 0, 0.00 and the like.
const ZERO = /^0*(\.0*)?$/

/**
 * The order's lines from the form's quantities. Zero leaves an item out. Every ordered
 * item must be on sale this week (`items`: by item id) and its quantity must fit the
 * unit's steps, or be whole pieces for the items in `byPiece`.
 */
export function orderLines(
  quantities: Record<string, string>,
  items: ReadonlyMap<string, OrderItem>,
  byPiece: readonly string[] = [],
): { ok: true; lines: OrderLineInput[] } | { ok: false; problems: Record<string, string> } {
  const pieceItems = new Set(byPiece)
  const lines: OrderLineInput[] = []
  const problems: Record<string, string> = {}
  for (const [itemId, text] of Object.entries(quantities)) {
    const item = items.get(itemId)
    if (!item) {
      // Zero of an item that is not on sale (any more) is simply nothing.
      if (!ZERO.test(text.trim())) problems[itemId] = 'This item is no longer on sale.'
      continue
    }
    const parsed = parseOrderAmount(text, item, pieceItems.has(itemId))
    if (!parsed.ok) problems[itemId] = parsed.error
    else if (!parsed.amount.quantity.isZero()) lines.push({ itemId, ...parsed.amount })
  }
  return Object.keys(problems).length > 0 ? { ok: false, problems } : { ok: true, lines }
}

/**
 * A stored order as the order form starts from it: the quantity of each ordered item by
 * item id, as typed (a number of pieces for the items in `byPiece`), and the note.
 */
export type SavedOrder = { quantities: Record<string, string>; byPiece: string[]; note: string }

/** The order form's starting point from a stored order and its lines. */
export function savedOrder(order: {
  note: string | null
  lines: readonly { itemId: string; quantity: DecimalValue; orderedPieces: number | null }[]
}): SavedOrder {
  return {
    quantities: Object.fromEntries(
      order.lines.map((line) => [line.itemId, line.orderedPieces !== null ? String(line.orderedPieces) : String(line.quantity)]),
    ),
    byPiece: order.lines.filter((line) => line.orderedPieces !== null).map((line) => line.itemId),
    note: order.note ?? '',
  }
}

/**
 * Whether a line asks for the same as before: the same number of pieces, or the same
 * quantity in the item's unit. A piece count is the same order even if its estimated kg
 * moved with the item's grams per piece.
 */
export function sameAmount(a: { quantity: DecimalValue; orderedPieces: number | null }, b: OrderAmount): boolean {
  if (a.orderedPieces !== null || b.orderedPieces !== null) return a.orderedPieces === b.orderedPieces
  return b.quantity.equals(a.quantity)
}

/**
 * The estimated total: each line at the week's price, rounded to the centavo, then
 * summed. A line with no price this week (the item went off sale) counts as zero.
 * Only an estimate: the bill uses the amounts actually packed.
 */
export function estimateTotal(lines: readonly { quantity: DecimalValue; unitPrice: DecimalValue | null }[]): Decimal {
  return sumLines(lines.flatMap((line) => (line.unitPrice === null ? [] : [lineTotal(line.quantity, line.unitPrice)])))
}
