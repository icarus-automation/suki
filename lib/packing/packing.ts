import type Decimal from 'decimal.js'
import { z } from 'zod'
import type { Unit } from '@/generated/prisma/enums'
import type { DecimalValue } from '../core/money'
import { parseQuantity, type ParsedQuantity } from '../core/quantity'

// Rules for packing an order, shared by the packing screen and the server actions.

/** What the packing screen sends: the packed amount of each line as typed, by item id. */
export const packingInputSchema = z.object({
  quantities: z
    .record(z.string().min(1).max(64), z.string().max(20))
    .refine((quantities) => Object.keys(quantities).length <= 500),
})

export type PackingInput = z.input<typeof packingInputSchema>

export type PackingResult =
  | { ok: true }
  /** problems: what is wrong with each line's packed amount, by item id. */
  | { ok: false; error: string; problems?: Record<string, string> }

/**
 * Reads a packed amount as typed: kg as the scale weighs them, up to 3 decimals (0.65,
 * 1.125), pieces and trays whole, and 0 when the item is not available. Unlike an order,
 * blank is not zero. A line ordered by the piece is packed in kg like any kg line.
 */
export function parsePackedQuantity(text: string, unit: Unit): ParsedQuantity {
  if (text.trim() === '') return { ok: false, error: 'Enter the amount packed, or 0 if not available.' }
  return parseQuantity(text, unit, 'pack')
}

export type PackedLine = {
  itemId: string
  /** What to store: null when packed as ordered, so the line keeps following the order. */
  packedQuantity: Decimal | null
}

/**
 * The packed amount to store for each line sent from the packing screen. Every amount
 * must fit the item's unit, and every item must be a line of the order (`lines`).
 * Lines not sent are left as they are.
 */
export function packedLines(
  quantities: Record<string, string>,
  lines: readonly { itemId: string; unit: Unit; quantity: DecimalValue }[],
): { ok: true; lines: PackedLine[] } | { ok: false; problems: Record<string, string> } {
  const byItem = new Map(lines.map((line) => [line.itemId, line]))
  const packed: PackedLine[] = []
  const problems: Record<string, string> = {}
  for (const [itemId, text] of Object.entries(quantities)) {
    const line = byItem.get(itemId)
    if (!line) {
      problems[itemId] = 'This item is no longer in the order.'
      continue
    }
    const parsed = parsePackedQuantity(text, line.unit)
    if (!parsed.ok) problems[itemId] = parsed.error
    else packed.push({ itemId, packedQuantity: parsed.quantity.equals(line.quantity) ? null : parsed.quantity })
  }
  return Object.keys(problems).length > 0 ? { ok: false, problems } : { ok: true, lines: packed }
}

export const REPLACEMENT_NOTE_MAX = 100

/** A replacement line as the owner adds it: the item, how much (as typed), and a short note. */
export const replacementInputSchema = z.object({
  itemId: z.string().min(1, 'Choose an item.').max(64),
  quantity: z.string().max(20),
  note: z
    .string()
    .trim()
    .min(1, 'Say what it replaces, like "For the eggplant".')
    .max(REPLACEMENT_NOTE_MAX, `Keep the note under ${REPLACEMENT_NOTE_MAX} characters.`),
})

export type ReplacementInput = z.input<typeof replacementInputSchema>

export type ReplacementResult =
  | { ok: true }
  | { ok: false; error: string; field?: 'itemId' | 'quantity' | 'note' }

/** Reads a replacement's quantity: like a packed one (kg weighed to the gram), and above zero. */
export function parseReplacementQuantity(text: string, unit: Unit): ParsedQuantity {
  const parsed = parseQuantity(text, unit, 'pack')
  if (parsed.ok && parsed.quantity.isZero()) return { ok: false, error: 'Enter how much you are adding.' }
  return parsed
}
