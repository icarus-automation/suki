import { describe, expect, it } from 'vitest'
import { computeBill, unpricedLines, type BillLineSource } from './bills'
import { formatPeso } from '../core/money'

function line(overrides: Partial<BillLineSource> & Pick<BillLineSource, 'itemId'>): BillLineSource {
  return {
    name: overrides.itemId,
    unit: 'kg',
    quantity: '1',
    orderedPieces: null,
    packedQuantity: null,
    unitPrice: '10.00',
    ...overrides,
  }
}

describe('computeBill', () => {
  it('bills 1.25 kg at ₱37.50 as ₱46.88', () => {
    const bill = computeBill([line({ itemId: 'carrots', quantity: '2', packedQuantity: '1.25', unitPrice: '37.50' })])
    // 1.25 × 37.50 = 46.875, rounded half-up to the centavo.
    expect(bill.lines[0].total.toFixed(2)).toBe('46.88')
    expect(formatPeso(bill.lines[0].total)).toBe('₱46.88')
    expect(bill.total.toFixed(2)).toBe('46.88')
  })

  it('totals the rounded lines', () => {
    const bill = computeBill([
      line({ itemId: 'carrots', packedQuantity: '1.25', unitPrice: '37.50' }), // 46.875 → 46.88
      line({ itemId: 'beans', quantity: '0.25', unitPrice: '22.50' }), // 5.625 → 5.63
      line({ itemId: 'eggs', unit: 'tray', quantity: '2', unitPrice: '210.00' }), // 420.00
    ])
    expect(bill.lines.map((l) => l.total.toFixed(2))).toEqual(['46.88', '5.63', '420.00'])
    // 46.88 + 5.63 + 420.00. Rounding the unrounded sum (472.50) would not match the lines.
    expect(bill.total.toFixed(2)).toBe('472.51')
  })

  it('uses the ordered quantity for a line not changed when packing', () => {
    const bill = computeBill([line({ itemId: 'carrots', quantity: '2', unitPrice: '80.00' })])
    expect(bill.lines[0].packed.toString()).toBe('2')
    expect(bill.lines[0].changed).toBe(false)
    expect(bill.total.toFixed(2)).toBe('160.00')
  })

  it('bills a line packed at 0 as not available, ₱0.00', () => {
    const bill = computeBill([
      line({ itemId: 'carrots', quantity: '2', packedQuantity: '0', unitPrice: '80.00' }),
      line({ itemId: 'eggs', unit: 'tray', quantity: '1', unitPrice: '210.00' }),
    ])
    expect(bill.lines[0]).toMatchObject({ available: false, changed: true })
    expect(bill.lines[0].total.toFixed(2)).toBe('0.00')
    expect(bill.total.toFixed(2)).toBe('210.00')
  })

  it('adds replacement lines at ₱0.00', () => {
    const lines = [line({ itemId: 'carrots', packedQuantity: '1.25', unitPrice: '37.50' })]
    const withReplacement = computeBill(lines, [
      { id: 'r1', name: 'Pechay', unit: 'kg', quantity: '0.5', note: 'For the eggplant' },
    ])
    expect(withReplacement.replacements[0].total.toFixed(2)).toBe('0.00')
    expect(withReplacement.replacements[0].quantity.toString()).toBe('0.5')
    expect(withReplacement.total.toFixed(2)).toBe(computeBill(lines).total.toFixed(2))
  })

  it('bills a weighed 0.65 kg exactly', () => {
    const bill = computeBill([line({ itemId: 'garlic', quantity: '0.25', packedQuantity: '0.65', unitPrice: '165.50' })])
    // 0.65 × 165.50 = 107.575 → 107.58
    expect(bill.lines[0].total.toFixed(2)).toBe('107.58')
  })

  it('bills a line ordered by the piece on the kg packed, not the estimate', () => {
    // 3 pieces, estimated 0.54 kg; 0.615 kg weighed.
    const bill = computeBill([
      line({ itemId: 'ampalaya', quantity: '0.54', orderedPieces: 3, packedQuantity: '0.615', unitPrice: '130.00' }),
    ])
    expect(bill.lines[0]).toMatchObject({ orderedPieces: 3, changed: true, available: true })
    expect(bill.lines[0].packed.toString()).toBe('0.615')
    // 0.615 × 130.00 = 79.95, not the estimated 0.54 × 130.00 = 70.20.
    expect(bill.total.toFixed(2)).toBe('79.95')
  })

  it('bills a line ordered by the piece at its estimate when packed as estimated', () => {
    const bill = computeBill([line({ itemId: 'ampalaya', quantity: '0.54', orderedPieces: 3, unitPrice: '130.00' })])
    expect(bill.lines[0]).toMatchObject({ orderedPieces: 3, changed: false })
    expect(bill.total.toFixed(2)).toBe('70.20')
  })

  it('bills a line with no price this week at ₱0.00, and reports it', () => {
    const lines = [
      line({ itemId: 'carrots', unitPrice: null }),
      line({ itemId: 'beans', unitPrice: null, packedQuantity: '0' }),
    ]
    expect(computeBill(lines).total.toFixed(2)).toBe('0.00')
    // A line packed at 0 needs no price.
    expect(unpricedLines(lines).map((l) => l.itemId)).toEqual(['carrots'])
  })
})
