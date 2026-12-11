import { describe, expect, it } from 'vitest'
import { formatQuantity, parseQuantity, stepQuantity } from './quantity'

/** The quantity as a string when accepted, or the error. */
function parse(text: string, unit: 'kg' | 'piece' | 'tray') {
  const result = parseQuantity(text, unit)
  return result.ok ? result.quantity.toString() : { error: result.error }
}

describe('parseQuantity: kg in steps of 0.25', () => {
  it.each(['0.25', '0.5', '0.75', '1', '1.75', '2.50', '0.250', '999'])('accepts %s kg', (text) => {
    expect(parseQuantity(text, 'kg').ok).toBe(true)
  })

  it.each(['0.3', '0.1', '0.2', '1.3', '0.125', '2.01'])('rejects %s kg', (text) => {
    expect(parse(text, 'kg')).toEqual({ error: 'Order kilos in steps of 0.25, like 0.5 or 1.75.' })
  })

  it('keeps the exact decimal, with no float error', () => {
    // As floats, 0.1 + 0.15 is 0.25000000000000006.
    expect(parse('0.25', 'kg')).toBe('0.25')
    expect(parse('1.750', 'kg')).toBe('1.75')
  })
})

describe('parseQuantity: packed kg are weighed to the gram', () => {
  function pack(text: string, unit: 'kg' | 'piece' | 'tray' = 'kg') {
    const result = parseQuantity(text, unit, 'pack')
    return result.ok ? result.quantity.toString() : { error: result.error }
  }

  it.each([
    ['0.65', '0.65'],
    ['1.125', '1.125'],
    ['0', '0'],
    ['0.585', '0.585'],
    ['1.3', '1.3'],
    ['2.500', '2.5'],
    ['.75', '0.75'],
    ['999', '999'],
  ])('accepts %s kg', (text, quantity) => {
    expect(pack(text)).toBe(quantity)
  })

  it.each(['1.1255', '0.0001', '0.6501'])('rejects %s kg, more than 3 decimals', (text) => {
    expect(pack(text)).toEqual({ error: 'Enter kilos with up to 3 decimals, like 0.65 or 1.125.' })
  })

  it.each(['-0.65', '-1', '+1', 'abc', '1,5'])('rejects %j', (text) => {
    expect(pack(text)).toEqual({ error: 'Enter kilos like 0.65 or 1.125.' })
  })

  it('still packs pieces and trays whole, and no more than the maximum', () => {
    expect(pack('2', 'piece')).toBe('2')
    expect(pack('1.5', 'tray')).toEqual({ error: 'Pack whole trays.' })
    expect(pack('999.001')).toEqual({ error: 'You can pack up to 999 kg.' })
  })

  it('leaves ordering in steps of 0.25', () => {
    expect(parse('0.65', 'kg')).toEqual({ error: 'Order kilos in steps of 0.25, like 0.5 or 1.75.' })
  })
})

describe('parseQuantity: extra bought from the supplier, to the gram', () => {
  function buy(text: string, unit: 'kg' | 'piece' | 'tray' = 'kg') {
    const result = parseQuantity(text, unit, 'buy')
    return result.ok ? result.quantity.toString() : { error: result.error }
  }

  it('takes kilos to the gram, and blank as none', () => {
    expect(buy('0.5')).toBe('0.5')
    expect(buy('0.1')).toBe('0.1')
    expect(buy('1.125')).toBe('1.125')
    expect(buy('')).toBe('0')
  })

  it('words its errors for buying', () => {
    expect(buy('0.0001')).toEqual({ error: 'Enter kilos with up to 3 decimals, like 0.5 or 1.25.' })
    expect(buy('-1')).toEqual({ error: 'Enter kilos like 0.5 or 1.25.' })
    expect(buy('1.5', 'piece')).toEqual({ error: 'Buy whole pieces.' })
    expect(buy('1000', 'tray')).toEqual({ error: 'You can buy up to 999 trays.' })
  })
})

describe('parseQuantity: pieces and trays are whole', () => {
  it.each(['1', '2', '12', '2.0'])('accepts %s', (text) => {
    expect(parseQuantity(text, 'piece').ok).toBe(true)
    expect(parseQuantity(text, 'tray').ok).toBe(true)
  })

  it('rejects 1.5 pieces', () => {
    expect(parse('1.5', 'piece')).toEqual({ error: 'Order whole pieces.' })
  })

  it('rejects 0.25 trays', () => {
    expect(parse('0.25', 'tray')).toEqual({ error: 'Order whole trays.' })
  })
})

describe('parseQuantity: zero and bad input', () => {
  it.each(['0', '', '  ', '0.00'])('reads %j as zero: not ordered', (text) => {
    expect(parse(text, 'kg')).toBe('0')
    expect(parse(text, 'piece')).toBe('0')
  })

  it('accepts a bare decimal point, as typed on a phone keypad', () => {
    expect(parse('.5', 'kg')).toBe('0.5')
    expect(parse('2.', 'piece')).toBe('2')
  })

  it.each(['-1', '1e2', 'abc', '1,5', '.', '1..5', '+2', 'Infinity', 'NaN', '1 000'])('rejects %j', (text) => {
    expect(parseQuantity(text, 'kg').ok).toBe(false)
    expect(parseQuantity(text, 'piece').ok).toBe(false)
  })

  it('rejects more than the maximum', () => {
    expect(parse('1000', 'piece')).toEqual({ error: 'You can order up to 999 pieces.' })
    expect(parse('999.25', 'kg')).toEqual({ error: 'You can order up to 999 kg.' })
  })
})

describe('stepQuantity', () => {
  it('steps kg by 0.25', () => {
    expect(stepQuantity('', 'kg', 1)).toBe('0.25')
    expect(stepQuantity('0.25', 'kg', 1)).toBe('0.5')
    expect(stepQuantity('1.75', 'kg', 1)).toBe('2')
    expect(stepQuantity('0.5', 'kg', -1)).toBe('0.25')
  })

  it('steps pieces and trays by 1', () => {
    expect(stepQuantity('', 'piece', 1)).toBe('1')
    expect(stepQuantity('2', 'tray', -1)).toBe('1')
  })

  it('moves a quantity between steps onto the nearest step in that direction', () => {
    expect(stepQuantity('0.3', 'kg', 1)).toBe('0.5')
    expect(stepQuantity('0.3', 'kg', -1)).toBe('0.25')
    // A weighed amount, as packed.
    expect(stepQuantity('0.65', 'kg', 1)).toBe('0.75')
    expect(stepQuantity('1.125', 'kg', -1)).toBe('1')
    expect(stepQuantity('1.5', 'piece', 1)).toBe('2')
    expect(stepQuantity('1.5', 'piece', -1)).toBe('1')
  })

  it('stays between zero and the maximum', () => {
    expect(stepQuantity('0', 'kg', -1)).toBe('0')
    expect(stepQuantity('abc', 'piece', -1)).toBe('0')
    expect(stepQuantity('999', 'piece', 1)).toBe('999')
  })
})

describe('formatQuantity', () => {
  it('shows the unit, singular or plural, without trailing zeros', () => {
    expect(formatQuantity('0.250', 'kg')).toBe('0.25 kg')
    expect(formatQuantity('1.000', 'piece')).toBe('1 piece')
    expect(formatQuantity('2', 'piece')).toBe('2 pieces')
    expect(formatQuantity('3', 'tray')).toBe('3 trays')
  })
})
