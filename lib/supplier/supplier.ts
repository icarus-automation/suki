import Decimal from 'decimal.js'
import type { Unit } from '@/generated/prisma/enums'
import type { DecimalValue } from '../core/money'
import { formatQuantity } from '../core/quantity'

// The week's supplier list: how much of each item to buy, for every order of the week.

export type SupplierSource = {
  itemId: string
  name: string
  unit: Unit
  /** For a line ordered by the piece: their estimated kg. */
  quantity: DecimalValue
  /** For a line ordered by the piece: how many. Left out or null otherwise. */
  orderedPieces?: number | null
}

export type SupplierLine = {
  itemId: string
  name: string
  unit: Unit
  /** Everything to buy: ordered plus replacements. */
  total: Decimal
  /** The part of the total that goes out as replacements. */
  replacement: Decimal
  /** Pieces ordered by the piece, whose estimated kg are part of the total. 0: none. */
  pieces: number
}

/**
 * The total of each item across all of a week's orders, pahabol ones included, plus the
 * week's replacement lines. Ordered amounts are used, not packed ones: this is what to buy.
 * Lines ordered by the piece count at their estimated kg, and their pieces are counted too.
 * Items with nothing to buy are left out. Sorted by item name.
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
      total: new Decimal(0),
      replacement: new Decimal(0),
      pieces: 0,
    }
    byItem.set(line.itemId, {
      ...current,
      total: current.total.plus(line.quantity),
      replacement: isReplacement ? current.replacement.plus(line.quantity) : current.replacement,
      pieces: current.pieces + (line.orderedPieces ?? 0),
    })
  }
  for (const line of orderLines) add(line, false)
  for (const line of replacementLines) add(line, true)
  return [...byItem.values()]
    .filter((line) => !line.total.isZero())
    .sort((a, b) => a.name.localeCompare(b.name))
}

/** The list as plain text for Messenger, one line per item, e.g. "Carrots — 4.25 kg". */
export function supplierText(lines: readonly SupplierLine[]): string {
  return lines.map((line) => `${line.name} — ${formatQuantity(line.total, line.unit)}`).join('\n')
}
