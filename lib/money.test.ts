import { describe, expect, it } from 'vitest'
import { formatPeso, lineTotal, sumLines } from './money'

describe('lineTotal', () => {
  it('prices 0.250 kg at ₱80.00 as ₱20.00', () => {
    const line = lineTotal('0.250', '80.00')
    expect(line.toFixed(2)).toBe('20.00')
    expect(formatPeso(line)).toBe('₱20.00')
  })

  it('rounds half-up to the centavo', () => {
    // 0.125 × 45.00 = 5.625
    expect(lineTotal('0.125', '45.00').toFixed(2)).toBe('5.63')
  })

  it('has no float error', () => {
    // As floats, 0.1 × 3 = 0.30000000000000004 and 1.005 rounds down to 1.00.
    expect(lineTotal('3', '0.10').toFixed(2)).toBe('0.30')
    expect(lineTotal('1', '1.005').toFixed(2)).toBe('1.01')
  })
})

describe('sumLines', () => {
  it('equals the sum of the rounded lines', () => {
    const lines = [lineTotal('0.125', '45.00'), lineTotal('0.125', '45.00'), lineTotal('0.250', '80.00')]
    expect(lines.map((line) => line.toFixed(2))).toEqual(['5.63', '5.63', '20.00'])

    // 5.63 + 5.63 + 20.00. Rounding the unrounded sum (5.625 + 5.625 + 20 = 31.25) would not match.
    expect(sumLines(lines).toFixed(2)).toBe('31.26')
  })

  it('rounds each line before adding', () => {
    expect(sumLines(['5.625', '5.625']).toFixed(2)).toBe('11.26')
  })

  it('is zero for no lines', () => {
    expect(sumLines([]).toFixed(2)).toBe('0.00')
  })
})

describe('formatPeso', () => {
  it('formats PHP with the en-PH locale', () => {
    expect(formatPeso('1234.5')).toBe('₱1,234.50')
    expect(formatPeso('80')).toBe('₱80.00')
  })
})
