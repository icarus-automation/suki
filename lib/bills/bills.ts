import Decimal from 'decimal.js'
import type { Unit } from '@/generated/prisma/enums'
import { lineTotal, sumLines, type DecimalValue } from '../core/money'

// How a packed order is billed. Nothing here is stored: a bill is worked out from the
// packed amounts and the week's prices each time it is shown, so it always matches them.

/** An order line as stored, with the week's price for its item. */
export type BillLineSource = {
  itemId: string
  name: string
  unit: Unit
  /** The ordered quantity: for a line ordered by the piece, their estimated kg. */
  quantity: DecimalValue
  /** For a kg item ordered by the piece: how many pieces. Null otherwise. */
  orderedPieces: number | null
  /** The packed quantity when it differs from the ordered one; null when packed as ordered. */
  packedQuantity: DecimalValue | null
  /** That week's price per unit, or null if the item has no price that week. */
  unitPrice: DecimalValue | null
}

/** A replacement line as stored. */
export type BillReplacementSource = {
  id: string
  name: string
  unit: Unit
  quantity: DecimalValue
  note: string
}

export type BillLine = {
  itemId: string
  name: string
  unit: Unit
  ordered: Decimal
  /** Ordered by the piece: how many. Its `ordered` kg is only their estimate. */
  orderedPieces: number | null
  packed: Decimal
  unitPrice: Decimal | null
  /** Packed quantity × price, rounded to the centavo. ₱0.00 when not available or unpriced. */
  total: Decimal
  /** False when packed at 0. */
  available: boolean
  /** The packed quantity differs from the ordered one. */
  changed: boolean
}

export type BillReplacement = {
  id: string
  name: string
  unit: Unit
  quantity: Decimal
  note: string
  /** Always ₱0.00: replacements are free. */
  total: Decimal
}

export type BillAmounts = {
  lines: BillLine[]
  replacements: BillReplacement[]
  /** The sum of the rounded line totals, so it always equals the lines the suki sees. */
  total: Decimal
}

/** How much of a line was packed: the ordered quantity unless the owner changed it. */
export function packedQuantity(line: { quantity: DecimalValue; packedQuantity: DecimalValue | null }): Decimal {
  return new Decimal(line.packedQuantity ?? line.quantity)
}

/**
 * The bill for an order: each line at its packed quantity × that week's price, rounded to
 * the centavo; replacement lines at ₱0.00; and the total of the rounded lines. A line
 * ordered by the piece is billed on the kg actually packed, never on its estimate alone.
 */
export function computeBill(
  lines: readonly BillLineSource[],
  replacements: readonly BillReplacementSource[] = [],
): BillAmounts {
  const billLines = lines.map((line): BillLine => {
    const ordered = new Decimal(line.quantity)
    const packed = packedQuantity(line)
    const unitPrice = line.unitPrice === null ? null : new Decimal(line.unitPrice)
    return {
      itemId: line.itemId,
      name: line.name,
      unit: line.unit,
      ordered,
      orderedPieces: line.orderedPieces,
      packed,
      unitPrice,
      total: unitPrice === null ? new Decimal(0) : lineTotal(packed, unitPrice),
      available: !packed.isZero(),
      changed: !packed.equals(ordered),
    }
  })
  const billReplacements = replacements.map(
    (replacement): BillReplacement => ({
      id: replacement.id,
      name: replacement.name,
      unit: replacement.unit,
      quantity: new Decimal(replacement.quantity),
      note: replacement.note,
      total: new Decimal(0),
    }),
  )
  return {
    lines: billLines,
    replacements: billReplacements,
    total: sumLines([...billLines, ...billReplacements].map((line) => line.total)),
  }
}

/** Lines packed above zero that have no price for the week: the order cannot be billed yet. */
export function unpricedLines(lines: readonly BillLineSource[]): BillLineSource[] {
  return lines.filter((line) => line.unitPrice === null && !packedQuantity(line).isZero())
}
