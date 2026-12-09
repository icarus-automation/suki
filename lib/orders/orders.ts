import type Decimal from 'decimal.js'
import { z } from 'zod'
import type { Unit } from '@/generated/prisma/enums'
import { lineTotal, sumLines, type DecimalValue } from '../core/money'
import { parseQuantity } from '../core/quantity'
import { isOrderingOpen } from '../core/time'

// Rules for a weekly order, shared by the order form and the server actions that save it.

export const ORDER_NOTE_MAX = 500

/** What the order form sends: the week it shows, a quantity per item id (as typed), and a note. */
export const orderInputSchema = z.object({
  weekId: z.string().min(1).max(64),
  quantities: z
    .record(z.string().min(1).max(64), z.string().max(20))
    .refine((quantities) => Object.keys(quantities).length <= 500),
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

export type OrderLineInput = { itemId: string; quantity: Decimal }

// Blank, 0, 0.00 and the like.
const ZERO = /^0*(\.0*)?$/

/**
 * The order's lines from the form's quantities. Zero leaves an item out. Every
 * ordered item must be on sale this week (`units`: unit by item id) and its
 * quantity must fit the unit's steps.
 */
export function orderLines(
  quantities: Record<string, string>,
  units: ReadonlyMap<string, Unit>,
): { ok: true; lines: OrderLineInput[] } | { ok: false; problems: Record<string, string> } {
  const lines: OrderLineInput[] = []
  const problems: Record<string, string> = {}
  for (const [itemId, text] of Object.entries(quantities)) {
    const unit = units.get(itemId)
    if (!unit) {
      // Zero of an item that is not on sale (any more) is simply nothing.
      if (!ZERO.test(text.trim())) problems[itemId] = 'This item is no longer on sale.'
      continue
    }
    const parsed = parseQuantity(text, unit)
    if (!parsed.ok) problems[itemId] = parsed.error
    else if (!parsed.quantity.isZero()) lines.push({ itemId, quantity: parsed.quantity })
  }
  return Object.keys(problems).length > 0 ? { ok: false, problems } : { ok: true, lines }
}

/**
 * The estimated total: each line at the week's price, rounded to the centavo, then
 * summed. A line with no price this week (the item went off sale) counts as zero.
 * Only an estimate: the bill uses the amounts actually packed.
 */
export function estimateTotal(lines: readonly { quantity: DecimalValue; unitPrice: DecimalValue | null }[]): Decimal {
  return sumLines(lines.flatMap((line) => (line.unitPrice === null ? [] : [lineTotal(line.quantity, line.unitPrice)])))
}
