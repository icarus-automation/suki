import Decimal from 'decimal.js'
import type { Unit } from '@/generated/prisma/enums'
import type { DecimalValue } from './money'

// Rules for how much of an item can be ordered, shared by the order form (as the
// suki types) and the server (the check that counts). Quantities are decimal
// strings or Decimals, never JS numbers.

/** How finely each unit is ordered: quarter kilos, whole pieces and whole trays. */
export const QUANTITY_STEP: Record<Unit, string> = { kg: '0.25', piece: '1', tray: '1' }

/**
 * How finely each unit is packed: kilos as the scale weighs them, to the gram (3 decimals,
 * as stored), and pieces and trays whole.
 */
export const PACKED_STEP: Record<Unit, string> = { kg: '0.001', piece: '1', tray: '1' }

const PLURAL: Record<Unit, string> = { kg: 'kg', piece: 'pieces', tray: 'trays' }

/** The most of one item a single order can ask for. */
export const MAX_QUANTITY = '999'

// Plain digits with an optional decimal point, like 2, 0.25, .5 or 1.: no sign, exponent,
// spaces or commas.
const PLAIN_DECIMAL = /^(?=\.?\d)\d{0,6}(\.\d{0,6})?$/

export type ParsedQuantity = { ok: true; quantity: Decimal } | { ok: false; error: string }

/**
 * What the quantity is for, which words its error messages: ordering it, packing it, or
 * buying extra of it from the supplier (the supplier list's pahabol buffer).
 */
export type QuantityUse = 'order' | 'pack' | 'buy'

const VERB: Record<QuantityUse, string> = { order: 'Order', pack: 'Pack', buy: 'Buy' }

/** What to say when kilos are not in the right steps, or not a number at all. */
const KG_ERRORS: Record<QuantityUse, { steps: string; format: string }> = {
  order: { steps: 'Order kilos in steps of 0.25, like 0.5 or 1.75.', format: 'Enter kilos like 0.25 or 1.5.' },
  pack: { steps: 'Enter kilos with up to 3 decimals, like 0.65 or 1.125.', format: 'Enter kilos like 0.65 or 1.125.' },
  buy: { steps: 'Enter kilos with up to 3 decimals, like 0.5 or 1.25.', format: 'Enter kilos like 0.5 or 1.25.' },
}

/**
 * Reads a quantity as typed. Blank counts as zero, which means the item is not ordered.
 * Ordered kg must be a multiple of 0.25; packed and bought kg are to the gram (up to 3
 * decimals). Pieces and trays are whole either way.
 */
export function parseQuantity(text: string, unit: Unit, use: QuantityUse = 'order'): ParsedQuantity {
  const trimmed = text.trim()
  if (trimmed === '') return { ok: true, quantity: new Decimal(0) }
  if (!PLAIN_DECIMAL.test(trimmed)) {
    return { ok: false, error: unit === 'kg' ? KG_ERRORS[use].format : 'Enter a whole number.' }
  }
  const quantity = new Decimal(trimmed)
  if (quantity.greaterThan(MAX_QUANTITY)) {
    return { ok: false, error: `You can ${use} up to ${formatQuantity(MAX_QUANTITY, unit)}.` }
  }
  const step = use === 'order' ? QUANTITY_STEP : PACKED_STEP
  if (!quantity.mod(step[unit]).isZero()) {
    return { ok: false, error: unit === 'kg' ? KG_ERRORS[use].steps : `${VERB[use]} whole ${PLURAL[unit]}.` }
  }
  return { ok: true, quantity }
}

/**
 * One step up or down from `text`, for the stepper buttons, in ordering steps (0.25 kg,
 * whole pieces and trays) also when packing. A quantity between two steps, like a weighed
 * 0.65 kg (or not a number), moves to the nearest step in that direction. Never below
 * zero or above the maximum.
 */
export function stepQuantity(text: string, unit: Unit, direction: 1 | -1): string {
  const trimmed = text.trim()
  const step = new Decimal(QUANTITY_STEP[unit])
  const steps = PLAIN_DECIMAL.test(trimmed) ? new Decimal(trimmed).div(step) : new Decimal(0)
  const next = direction === 1 ? steps.floor().plus(1) : steps.ceil().minus(1)
  return Decimal.min(Decimal.max(next.times(step), '0'), MAX_QUANTITY).toString()
}

/** The unit's name for `amount` of it: kg, piece or pieces, tray or trays. */
export function unitName(unit: Unit, amount: DecimalValue): string {
  return new Decimal(amount).equals(1) ? unit : PLURAL[unit]
}

/** A quantity with its unit and without trailing zeros, e.g. "0.25 kg", "1 piece", "3 trays". */
export function formatQuantity(quantity: DecimalValue, unit: Unit): string {
  const amount = new Decimal(quantity)
  return `${amount.toString()} ${unitName(unit, amount)}`
}
