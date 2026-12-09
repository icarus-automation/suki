import { describe, expect, it } from 'vitest'
import { packedLines, parsePackedQuantity, parseReplacementQuantity } from './packing'

const lines = [
  { itemId: 'carrots', unit: 'kg' as const, quantity: '2.000' },
  { itemId: 'eggs', unit: 'tray' as const, quantity: '1.000' },
]

describe('parsePackedQuantity', () => {
  it('takes kg in steps of 0.25', () => {
    expect(parsePackedQuantity('1.25', 'kg')).toMatchObject({ ok: true })
    expect(parsePackedQuantity('1.3', 'kg')).toEqual({ ok: false, error: 'Pack kilos in steps of 0.25, like 0.5 or 1.75.' })
  })

  it('takes whole pieces and trays', () => {
    expect(parsePackedQuantity('2', 'piece')).toMatchObject({ ok: true })
    expect(parsePackedQuantity('1.5', 'tray')).toEqual({ ok: false, error: 'Pack whole trays.' })
  })

  it('takes 0 for not available, but not blank', () => {
    const zero = parsePackedQuantity('0', 'kg')
    expect(zero.ok && zero.quantity.isZero()).toBe(true)
    expect(parsePackedQuantity(' ', 'kg')).toEqual({ ok: false, error: 'Enter the amount packed, or 0 if not available.' })
  })
})

describe('packedLines', () => {
  it('stores nothing for a line packed as ordered, so it keeps following the order', () => {
    const result = packedLines({ carrots: '2', eggs: '1' }, lines)
    expect(result).toEqual({
      ok: true,
      lines: [
        { itemId: 'carrots', packedQuantity: null },
        { itemId: 'eggs', packedQuantity: null },
      ],
    })
  })

  it('stores a changed amount, and 0 for not available', () => {
    const result = packedLines({ carrots: '1.25', eggs: '0' }, lines)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.lines.map((line) => [line.itemId, line.packedQuantity?.toString()])).toEqual([
      ['carrots', '1.25'],
      ['eggs', '0'],
    ])
  })

  it('rejects 1.3 kg and an item not in the order', () => {
    expect(packedLines({ carrots: '1.3', beans: '1' }, lines)).toEqual({
      ok: false,
      problems: {
        carrots: 'Pack kilos in steps of 0.25, like 0.5 or 1.75.',
        beans: 'This item is no longer in the order.',
      },
    })
  })
})

describe('parseReplacementQuantity', () => {
  it('must be above zero', () => {
    expect(parseReplacementQuantity('0', 'kg')).toEqual({ ok: false, error: 'Enter how much you are adding.' })
    expect(parseReplacementQuantity('0.5', 'kg')).toMatchObject({ ok: true })
    expect(parseReplacementQuantity('0.3', 'kg').ok).toBe(false)
  })
})
