import { describe, expect, it } from 'vitest'
import { formatSupplierAmount, supplierAmountParts, supplierList, supplierText } from './supplier'

const ampalaya = { itemId: 'ampalaya', name: 'Ampalaya', unit: 'kg' as const }
const carrots = { itemId: 'carrots', name: 'Carrots', unit: 'kg' as const }
const eggs = { itemId: 'eggs', name: 'Eggs', unit: 'tray' as const }
const pechay = { itemId: 'pechay', name: 'Pechay', unit: 'kg' as const }
const upo = { itemId: 'upo', name: 'Upo', unit: 'piece' as const }

describe('supplierList', () => {
  // Two orders: one on time, one pahabol. Both count the same.
  const orderLines = [
    { ...carrots, quantity: '2.000' },
    { ...eggs, quantity: '1.000' },
    { ...carrots, quantity: '1.750' },
  ]
  const replacementLines = [
    { ...carrots, quantity: '0.500' },
    { ...pechay, quantity: '0.250' },
  ]

  it('totals each item across orders and replacements, by name', () => {
    const list = supplierList(orderLines, replacementLines)
    expect(list.map((line) => [line.name, line.quantity.toString(), line.replacement.toString(), line.pieces])).toEqual([
      ['Carrots', '4.25', '0.5', 0],
      ['Eggs', '1', '0', 0],
      ['Pechay', '0.25', '0.25', 0],
    ])
  })

  it('keeps pieces ordered by the piece apart from the kilos, ignoring their estimated kg', () => {
    const list = supplierList(
      [
        { ...carrots, quantity: '1.100', orderedPieces: 10 },
        { ...carrots, quantity: '0.500' },
        { ...carrots, quantity: '0.330', orderedPieces: 3 },
        { ...eggs, quantity: '1.000', orderedPieces: null },
      ],
      [{ ...carrots, quantity: '0.250' }],
    )
    expect(list.map((line) => [line.name, line.quantity.toString(), line.pieces])).toEqual([
      ['Carrots', '0.75', 13],
      ['Eggs', '1', 0],
    ])
  })

  it('keeps an item ordered only by the piece, with no kilos', () => {
    const list = supplierList([{ ...ampalaya, quantity: '0.440', orderedPieces: 4 }], [])
    expect(list.map((line) => [line.name, line.quantity.toString(), line.pieces])).toEqual([['Ampalaya', '0', 4]])
  })

  it('is empty with no orders', () => {
    expect(supplierList([], [])).toEqual([])
  })
})

describe('supplierAmountParts', () => {
  it('gives the amount in the item’s unit, then the pieces, each to keep on one line', () => {
    expect(supplierAmountParts({ unit: 'kg', quantity: '2', pieces: 4 }, '0.5')).toEqual(['2.5 kg', '4 pcs'])
    expect(supplierAmountParts({ unit: 'kg', quantity: '0', pieces: 4 })).toEqual(['4 pcs'])
    expect(supplierAmountParts({ unit: 'tray', quantity: '1', pieces: 0 })).toEqual(['1 tray'])
  })
})

describe('formatSupplierAmount', () => {
  it('shows kilos and pieces together, or whichever there is', () => {
    expect(formatSupplierAmount({ unit: 'kg', quantity: '2', pieces: 4 })).toBe('2 kg and 4 pcs')
    expect(formatSupplierAmount({ unit: 'kg', quantity: '2', pieces: 0 })).toBe('2 kg')
    expect(formatSupplierAmount({ unit: 'kg', quantity: '0', pieces: 4 })).toBe('4 pcs')
    expect(formatSupplierAmount({ unit: 'kg', quantity: '0', pieces: 1 })).toBe('1 pc')
  })

  it('shows pieces and trays in their own unit', () => {
    expect(formatSupplierAmount({ unit: 'piece', quantity: '3', pieces: 0 })).toBe('3 pieces')
    expect(formatSupplierAmount({ unit: 'tray', quantity: '1', pieces: 0 })).toBe('1 tray')
  })

  it('adds the pahabol buffer to the amount in the item’s unit, never to the pieces', () => {
    expect(formatSupplierAmount({ unit: 'kg', quantity: '2', pieces: 0 }, '0.5')).toBe('2.5 kg')
    expect(formatSupplierAmount({ unit: 'kg', quantity: '2', pieces: 4 }, '0.5')).toBe('2.5 kg and 4 pcs')
    expect(formatSupplierAmount({ unit: 'kg', quantity: '0', pieces: 4 }, '0.5')).toBe('0.5 kg and 4 pcs')
    expect(formatSupplierAmount({ unit: 'piece', quantity: '3', pieces: 0 }, '2')).toBe('5 pieces')
    expect(formatSupplierAmount({ unit: 'tray', quantity: '1', pieces: 0 }, '1')).toBe('2 trays')
  })

  it('adds the buffer exactly, with no float error', () => {
    // As floats, 0.1 + 0.2 is 0.30000000000000004.
    expect(formatSupplierAmount({ unit: 'kg', quantity: '0.1', pieces: 0 }, '0.2')).toBe('0.3 kg')
  })
})

describe('supplierText', () => {
  const list = supplierList(
    [
      { ...ampalaya, quantity: '2.000' },
      { ...ampalaya, quantity: '0.550', orderedPieces: 5 },
      { ...carrots, quantity: '2.500' },
      { ...carrots, quantity: '0.240', orderedPieces: 3 },
      { ...upo, quantity: '2.000' },
    ],
    [],
  )

  it('copies as the owner’s bulleted supplier message, under SUKI', () => {
    expect(supplierText(list)).toBe(
      ['SUKI', '• Ampalaya - 2 kg and 5 pcs', '• Carrots - 2.5 kg and 3 pcs', '• Upo - 2 pieces'].join('\n'),
    )
  })

  it('adds each item’s pahabol buffer', () => {
    expect(supplierText(list, { ampalaya: '0.5', upo: '1' })).toBe(
      ['SUKI', '• Ampalaya - 2.5 kg and 5 pcs', '• Carrots - 2.5 kg and 3 pcs', '• Upo - 3 pieces'].join('\n'),
    )
  })

  it('takes lines with their amounts as strings, as the page passes them to the browser', () => {
    expect(supplierText([{ itemId: 'carrots', name: 'Carrots', unit: 'kg', quantity: '0', pieces: 3 }], { carrots: '0.25' })).toBe(
      'SUKI\n• Carrots - 0.25 kg and 3 pcs',
    )
  })

  it('is empty with nothing to buy', () => {
    expect(supplierText([])).toBe('')
  })
})
