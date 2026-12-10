import { describe, expect, it } from 'vitest'
import { packedLines, parsePackedQuantity, parseReplacementQuantity } from './packing'

const lines = [
  { itemId: 'carrots', unit: 'kg' as const, quantity: '2.000' },
  { itemId: 'eggs', unit: 'tray' as const, quantity: '1.000' },
]

describe('parsePackedQuantity', () => {
  it('takes kg as weighed, up to 3 decimals', () => {
    for (const [text, quantity] of [
      ['0.65', '0.65'],
      ['1.125', '1.125'],
      ['1.25', '1.25'],
    ]) {
      const parsed = parsePackedQuantity(text, 'kg')
      expect(parsed.ok && parsed.quantity.toString()).toBe(quantity)
    }
  })

  it('rejects kg with more than 3 decimals, and negative kg', () => {
    expect(parsePackedQuantity('1.1255', 'kg')).toEqual({
      ok: false,
      error: 'Enter kilos with up to 3 decimals, like 0.65 or 1.125.',
    })
    expect(parsePackedQuantity('-0.65', 'kg')).toEqual({ ok: false, error: 'Enter kilos like 0.65 or 1.125.' })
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

  it('stores the weighed 0.65 kg as it is', () => {
    const result = packedLines({ carrots: '0.65' }, lines)
    expect(result.ok && result.lines.map((line) => line.packedQuantity?.toFixed(3))).toEqual(['0.650'])
  })

  it('stores nothing for a line ordered by the piece packed at its estimated kg, and the weighed kg otherwise', () => {
    // 3 pieces at 180 g: 0.54 kg estimated.
    const pieceLines = [{ itemId: 'ampalaya', unit: 'kg' as const, quantity: '0.540' }]
    expect(packedLines({ ampalaya: '0.54' }, pieceLines)).toEqual({
      ok: true,
      lines: [{ itemId: 'ampalaya', packedQuantity: null }],
    })
    const weighed = packedLines({ ampalaya: '0.615' }, pieceLines)
    expect(weighed.ok && weighed.lines[0].packedQuantity?.toString()).toBe('0.615')
  })

  it('rejects 1.3001 kg and an item not in the order', () => {
    expect(packedLines({ carrots: '1.3001', beans: '1' }, lines)).toEqual({
      ok: false,
      problems: {
        carrots: 'Enter kilos with up to 3 decimals, like 0.65 or 1.125.',
        beans: 'This item is no longer in the order.',
      },
    })
  })
})

describe('parseReplacementQuantity', () => {
  it('must be above zero', () => {
    expect(parseReplacementQuantity('0', 'kg')).toEqual({ ok: false, error: 'Enter how much you are adding.' })
    expect(parseReplacementQuantity('0.5', 'kg')).toMatchObject({ ok: true })
    // Weighed like any packed amount.
    expect(parseReplacementQuantity('0.3', 'kg')).toMatchObject({ ok: true })
    expect(parseReplacementQuantity('0.3001', 'kg').ok).toBe(false)
    expect(parseReplacementQuantity('1.5', 'piece').ok).toBe(false)
  })
})
