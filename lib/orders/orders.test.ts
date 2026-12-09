import { TZDate } from '@date-fns/tz'
import { describe, expect, it } from 'vitest'
import { estimateTotal, orderLines, savePolicy } from './orders'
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
    ['carrots', 'kg'],
    ['cabbage', 'piece'],
    ['eggs', 'tray'],
  ] as const)

  it('keeps the items ordered and leaves out zeros', () => {
    const result = orderLines({ carrots: '0.25', cabbage: '2', eggs: '0' }, units)
    expect(result.ok && result.lines.map((line) => [line.itemId, line.quantity.toString()])).toEqual([
      ['carrots', '0.25'],
      ['cabbage', '2'],
    ])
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

  it('leaves out a line with no price', () => {
    expect(estimateTotal([{ quantity: '1', unitPrice: null }]).toFixed(2)).toBe('0.00')
  })
})
