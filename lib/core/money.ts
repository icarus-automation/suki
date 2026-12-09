import Decimal from 'decimal.js'

/**
 * A decimal amount as it arrives from Prisma (Decimal) or a form (string).
 * JS numbers are deliberately not accepted: money never passes through a float.
 */
export type DecimalValue = Decimal | string

const pesoFormat = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' })

/** Round half-up to the centavo. */
function toCentavo(amount: DecimalValue): Decimal {
  return new Decimal(amount).toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
}

/** Quantity × price per unit, rounded to the centavo. 0.250 kg at ₱80.00 → ₱20.00. */
export function lineTotal(quantity: DecimalValue, unitPrice: DecimalValue): Decimal {
  return toCentavo(new Decimal(quantity).times(unitPrice))
}

/**
 * Total of a bill: the sum of its lines, each rounded to the centavo first, so the
 * total always equals the sum of the line amounts the customer sees.
 */
export function sumLines(lines: readonly DecimalValue[]): Decimal {
  return lines.reduce<Decimal>((total, line) => total.plus(toCentavo(line)), new Decimal(0))
}

/** Format as Philippine pesos, e.g. ₱1,234.50. */
export function formatPeso(amount: DecimalValue): string {
  return pesoFormat.format(toCentavo(amount).toFixed(2) as `${number}`)
}
