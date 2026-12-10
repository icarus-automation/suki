import Decimal from 'decimal.js'
import type { Unit } from '@/generated/prisma/enums'
import type { DecimalValue } from '../core/money'
import { MAX_QUANTITY, QUANTITY_STEP, formatQuantity, parseQuantity } from '../core/quantity'

// kg items ordered by the piece. The owner sets an estimated weight per piece on the item.
// A suki who orders by the piece sees, and the order stores, the estimated kg; packing
// weighs the actual kg, and the bill uses that.

/** The heaviest piece the owner can estimate, in grams. */
export const MAX_GRAMS_PER_PIECE = 9999

export type ParsedGrams = { ok: true; grams: number | null } | { ok: false; error: string }

/** Reads the estimated grams per piece as typed: a whole number of grams, or blank for none. */
export function parseGramsPerPiece(text: string): ParsedGrams {
  const trimmed = text.trim()
  if (trimmed === '') return { ok: true, grams: null }
  if (!/^\d{1,6}$/.test(trimmed)) return { ok: false, error: 'Enter whole grams, like 110.' }
  const grams = Number(trimmed)
  if (grams === 0) return { ok: false, error: 'Enter grams above 0, or leave it blank.' }
  if (grams > MAX_GRAMS_PER_PIECE) return { ok: false, error: `Enter ${MAX_GRAMS_PER_PIECE} g or less.` }
  return { ok: true, grams }
}

/** An item's grams per piece if it can be ordered by the piece (a kg item with one set), else null. */
export function pieceGrams(item: { unit: Unit; gramsPerPiece: number | null }): number | null {
  return item.unit === 'kg' ? item.gramsPerPiece : null
}

/** The estimated kg of `pieces` pieces at `gramsPerPiece` each, to the gram. 3 × 180 g → 0.54. */
export function estimateKg(pieces: DecimalValue | number, gramsPerPiece: number): Decimal {
  return new Decimal(pieces).times(gramsPerPiece).div(1000).toDecimalPlaces(3, Decimal.ROUND_HALF_UP)
}

/**
 * Grams per piece the other way round, for the owner who thinks in pieces per kilo:
 * "≈ 9.1 pcs/kg" for 110 g, "≈ 11 pcs/kg" for 90 g, "≈ 1.5 kg per piece" for 1,500 g.
 */
export function piecesPerKgLabel(gramsPerPiece: number): string {
  if (gramsPerPiece > 1000) {
    return `≈ ${new Decimal(gramsPerPiece).div(1000).toDecimalPlaces(1).toString()} kg per piece`
  }
  const perKg = new Decimal(1000).div(gramsPerPiece)
  const shown = perKg.toDecimalPlaces(perKg.greaterThanOrEqualTo(10) ? 0 : 1)
  return `≈ ${shown.toString()} ${shown.equals(1) ? 'pc' : 'pcs'}/kg`
}

/** A number of pieces, short: "1 pc", "3 pcs". */
export function formatPieces(pieces: number): string {
  return `${pieces} ${pieces === 1 ? 'pc' : 'pcs'}`
}

/** A line ordered by the piece, with its estimated kg: "3 pcs (≈ 0.54 kg)". */
export function formatPieceOrder(pieces: number, estimatedKg: DecimalValue): string {
  return `${formatPieces(pieces)} (≈ ${formatQuantity(estimatedKg, 'kg')})`
}

/**
 * The amount to show once an item is switched between kilos and pieces: about the same
 * weight, in the new way of ordering. Kilos become the nearest whole number of pieces,
 * and pieces the nearest 0.25 kg, at least one step. Nothing, or an amount that cannot
 * be read, becomes blank.
 */
export function switchAmount(text: string, toPieces: boolean, gramsPerPiece: number): string {
  if (toPieces) {
    const kg = parseQuantity(text, 'kg', 'pack')
    if (!kg.ok || kg.quantity.isZero()) return ''
    const pieces = kg.quantity.times(1000).div(gramsPerPiece).toDecimalPlaces(0, Decimal.ROUND_HALF_UP)
    return Decimal.min(Decimal.max(pieces, 1), MAX_QUANTITY).toString()
  }
  const pieces = parseQuantity(text, 'piece')
  if (!pieces.ok || pieces.quantity.isZero()) return ''
  const step = QUANTITY_STEP.kg
  const kg = estimateKg(pieces.quantity, gramsPerPiece).div(step).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).times(step)
  return Decimal.min(Decimal.max(kg, step), MAX_QUANTITY).toString()
}
