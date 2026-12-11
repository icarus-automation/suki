import Decimal from 'decimal.js'
import type { Unit } from '@/generated/prisma/enums'
import type { DecimalValue } from '../core/money'
import { formatQuantity } from '../core/quantity'
import { formatPieces } from '../items/pieces'

// The week's supplier list: how much of each item to buy, for every order of the week.

export type SupplierSource = {
  itemId: string
  name: string
  unit: Unit
  /** In the item's unit. For a line ordered by the piece, its estimated kg, which is not used here. */
  quantity: DecimalValue
  /** For a kg item ordered by the piece: how many. Left out or null otherwise. */
  orderedPieces?: number | null
}

/**
 * How much of one item to buy: an amount in the item's unit and, for a kg item, pieces on top.
 * Pieces are never turned into kilos here: one piece's weight varies too much from week to
 * week for the supplier to go by an estimate.
 */
export type SupplierAmount = {
  unit: Unit
  /** In the item's unit: what was ordered in it, plus replacements. */
  quantity: DecimalValue
  /** A kg item's pieces ordered by the piece. 0: none. */
  pieces: number
}

export type SupplierLine = SupplierAmount & {
  itemId: string
  name: string
  quantity: Decimal
  /** The part of `quantity` that goes out as replacements. */
  replacement: Decimal
}

/**
 * The total of each item across all of a week's orders, pahabol ones included, plus the
 * week's replacement lines. Ordered amounts are used, not packed ones: this is what to buy.
 * Lines ordered by the piece count as pieces, apart from the kilos. Items with nothing to
 * buy are left out. Sorted by item name.
 */
export function supplierList(
  orderLines: readonly SupplierSource[],
  replacementLines: readonly SupplierSource[],
): SupplierLine[] {
  const byItem = new Map<string, SupplierLine>()
  const add = (line: SupplierSource, isReplacement: boolean) => {
    const current = byItem.get(line.itemId) ?? {
      itemId: line.itemId,
      name: line.name,
      unit: line.unit,
      quantity: new Decimal(0),
      replacement: new Decimal(0),
      pieces: 0,
    }
    const pieces = isReplacement ? 0 : (line.orderedPieces ?? 0)
    byItem.set(line.itemId, {
      ...current,
      quantity: pieces > 0 ? current.quantity : current.quantity.plus(line.quantity),
      replacement: isReplacement ? current.replacement.plus(line.quantity) : current.replacement,
      pieces: current.pieces + pieces,
    })
  }
  for (const line of orderLines) add(line, false)
  for (const line of replacementLines) add(line, true)
  return [...byItem.values()]
    .filter((line) => !line.quantity.isZero() || line.pieces > 0)
    .sort((a, b) => a.name.localeCompare(b.name))
}

/**
 * The parts of the amount to buy, with `buffer` (the pahabol buffer, in the item's unit)
 * added: the amount in the item's unit, then any pieces. ["2.5 kg", "4 pcs"], ["4 pcs"].
 */
export function supplierAmountParts(amount: SupplierAmount, buffer: DecimalValue = '0'): string[] {
  const total = new Decimal(amount.quantity).plus(buffer)
  const parts: string[] = []
  if (!total.isZero() || amount.pieces === 0) parts.push(formatQuantity(total, amount.unit))
  if (amount.pieces > 0) parts.push(formatPieces(amount.pieces))
  return parts
}

/** The amount to buy as the supplier reads it: "2.5 kg and 4 pcs", "2 kg", "4 pcs", "3 pieces", "1 tray". */
export function formatSupplierAmount(amount: SupplierAmount, buffer: DecimalValue = '0'): string {
  return supplierAmountParts(amount, buffer).join(' and ')
}

/** The copied list's heading: the owner's name for her suki orders when she messages the supplier. */
export const SUPPLIER_TEXT_HEADING = 'SUKI'

/**
 * The list as text for Messenger, the way the owner writes to her supplier: the heading, then
 * one bullet per item, e.g. "• Carrots - 2.5 kg and 3 pcs". `buffers` holds each item's
 * pahabol buffer by item id; an item without one has none.
 */
export function supplierText(
  lines: readonly (SupplierAmount & { itemId: string; name: string })[],
  buffers: Readonly<Record<string, DecimalValue>> = {},
): string {
  if (lines.length === 0) return ''
  const bullets = lines.map((line) => `• ${line.name} - ${formatSupplierAmount(line, buffers[line.itemId])}`)
  return [SUPPLIER_TEXT_HEADING, ...bullets].join('\n')
}
