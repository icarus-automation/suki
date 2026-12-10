import { TZDate } from '@date-fns/tz'
import { describe, expect, it } from 'vitest'
import Decimal from 'decimal.js'
import { NOT_BY_PIECE, estimateTotal, orderLines, parseOrderAmount, sameAmount, savePolicy, savedOrder } from './orders'
import { MANILA } from '../core/time'

/** An instant given as a Manila wall-clock time (month is 1-based). */
function manila(year: number, month: number, day: number, hour: number, minute = 0): Date {
  return new Date(new TZDate(year, month - 1, day, hour, minute, MANILA).getTime())
}

// Orders close Sat Dec 12, 2026, 4:00 PM Manila = 08:00 UTC.
const week = { cutoffAt: new Date('2026-12-12T08:00:00.000Z') }

describe('savePolicy', () => {
  it('lets a suki save at Saturday 3:59 PM Manila', () => {
    expect(savePolicy('suki', week, manila(2026, 12, 12, 15, 59))).toEqual({ allowed: true, pahabol: false })
  })

  it('rejects a suki save at Saturday 4:00 PM Manila', () => {
    expect(savePolicy('suki', week, manila(2026, 12, 12, 16, 0))).toEqual({ allowed: false })
  })

  it('rejects a suki save after the cutoff', () => {
    expect(savePolicy('suki', week, manila(2026, 12, 14, 9, 0))).toEqual({ allowed: false })
  })

  it('lets the owner save before the cutoff, not pahabol', () => {
    expect(savePolicy('owner', week, manila(2026, 12, 12, 15, 59))).toEqual({ allowed: true, pahabol: false })
  })

  it('lets the owner save from Saturday 4:00 PM Manila on, as pahabol', () => {
    expect(savePolicy('owner', week, manila(2026, 12, 12, 16, 0))).toEqual({ allowed: true, pahabol: true })
    expect(savePolicy('owner', week, manila(2026, 12, 14, 9, 0))).toEqual({ allowed: true, pahabol: true })
  })
})

describe('orderLines', () => {
  const units = new Map([
    ['carrots', { unit: 'kg', gramsPerPiece: 110 }],
    ['garlic', { unit: 'kg', gramsPerPiece: null }],
    ['cabbage', { unit: 'piece', gramsPerPiece: null }],
    ['eggs', { unit: 'tray', gramsPerPiece: null }],
  ] as const)

  const shown = (result: ReturnType<typeof orderLines>) =>
    result.ok && result.lines.map((line) => [line.itemId, line.quantity.toString(), line.orderedPieces])

  it('keeps the items ordered and leaves out zeros', () => {
    const result = orderLines({ carrots: '0.25', cabbage: '2', eggs: '0' }, units)
    expect(shown(result)).toEqual([
      ['carrots', '0.25', null],
      ['cabbage', '2', null],
    ])
  })

  it('stores a kg item ordered by the piece as its pieces and their estimated kg', () => {
    // 10 carrots at 110 g: 1.1 kg.
    const result = orderLines({ carrots: '10', cabbage: '1' }, units, ['carrots'])
    expect(shown(result)).toEqual([
      ['carrots', '1.1', 10],
      ['cabbage', '1', null],
    ])
  })

  it('rejects part pieces, and pieces of an item that cannot be ordered by the piece', () => {
    expect(orderLines({ carrots: '2.5', garlic: '3', cabbage: '0' }, units, ['carrots', 'garlic', 'cabbage'])).toEqual({
      ok: false,
      problems: { carrots: 'Order whole pieces.', garlic: NOT_BY_PIECE },
    })
  })

  it('reports 0.3 kg and 1.5 pieces by item', () => {
    expect(orderLines({ carrots: '0.3', cabbage: '1.5', eggs: '1' }, units)).toEqual({
      ok: false,
      problems: {
        carrots: 'Order kilos in steps of 0.25, like 0.5 or 1.75.',
        cabbage: 'Order whole pieces.',
      },
    })
  })

  it('rejects an item that is not on sale, unless it is zero', () => {
    expect(orderLines({ mango: '0' }, units)).toEqual({ ok: true, lines: [] })
    expect(orderLines({ mango: '1' }, units)).toEqual({
      ok: false,
      problems: { mango: 'This item is no longer on sale.' },
    })
  })
})

describe('parseOrderAmount', () => {
  const ampalaya = { unit: 'kg', gramsPerPiece: 180 } as const

  it('reads kg in steps of 0.25, or whole pieces by the piece', () => {
    expect(parseOrderAmount('0.5', ampalaya, false)).toEqual({
      ok: true,
      amount: { quantity: new Decimal('0.5'), orderedPieces: null },
    })
    // 3 × 180 g = 0.54 kg.
    expect(parseOrderAmount('3', ampalaya, true)).toEqual({
      ok: true,
      amount: { quantity: new Decimal('0.54'), orderedPieces: 3 },
    })
    expect(parseOrderAmount('0.54', ampalaya, false)).toMatchObject({ ok: false })
    expect(parseOrderAmount('', ampalaya, true)).toEqual({
      ok: true,
      amount: { quantity: new Decimal(0), orderedPieces: null },
    })
  })

  it('allows no pieces of an item with no grams per piece', () => {
    expect(parseOrderAmount('3', { unit: 'kg', gramsPerPiece: null }, true)).toEqual({ ok: false, error: NOT_BY_PIECE })
    expect(parseOrderAmount('3', { unit: 'piece', gramsPerPiece: 180 }, true)).toEqual({ ok: false, error: NOT_BY_PIECE })
  })
})

describe('sameAmount', () => {
  it('compares pieces by count, kg by value, and never pieces with kg', () => {
    const pieces = (count: number, kg: string) => ({ quantity: new Decimal(kg), orderedPieces: count })
    const kg = (amount: string) => ({ quantity: new Decimal(amount), orderedPieces: null })
    expect(sameAmount({ quantity: '1.500', orderedPieces: null }, kg('1.5'))).toBe(true)
    expect(sameAmount({ quantity: '1.500', orderedPieces: null }, kg('1.25'))).toBe(false)
    // The estimate moved with the grams per piece; the suki still asks for 3 pieces.
    expect(sameAmount({ quantity: '0.540', orderedPieces: 3 }, pieces(3, '0.6'))).toBe(true)
    expect(sameAmount({ quantity: '0.540', orderedPieces: 3 }, pieces(4, '0.72'))).toBe(false)
    expect(sameAmount({ quantity: '0.500', orderedPieces: null }, pieces(5, '0.5'))).toBe(false)
  })
})

describe('savedOrder', () => {
  it('starts the form at the pieces of a line ordered by the piece', () => {
    expect(
      savedOrder({
        note: null,
        lines: [
          { itemId: 'ampalaya', quantity: '0.6', orderedPieces: 3 },
          { itemId: 'garlic', quantity: '0.25', orderedPieces: null },
        ],
      }),
    ).toEqual({ quantities: { ampalaya: '3', garlic: '0.25' }, byPiece: ['ampalaya'], note: '' })
  })
})

describe('estimateTotal', () => {
  it('prices each line, rounds it, and adds them up', () => {
    // 0.25 kg × ₱80.00 = ₱20.00; 2 × ₱45.50 = ₱91.00
    expect(
      estimateTotal([
        { quantity: '0.25', unitPrice: '80.00' },
        { quantity: '2', unitPrice: '45.50' },
      ]).toFixed(2),
    ).toBe('111.00')
  })

  it('prices a line ordered by the piece at its estimated kg', () => {
    // 3 pieces ≈ 0.54 kg × ₱130.00 = ₱70.20
    expect(estimateTotal([{ quantity: '0.54', unitPrice: '130.00' }]).toFixed(2)).toBe('70.20')
  })

  it('leaves out a line with no price', () => {
    expect(estimateTotal([{ quantity: '1', unitPrice: null }]).toFixed(2)).toBe('0.00')
  })
})
