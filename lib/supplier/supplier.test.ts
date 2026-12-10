import { describe, expect, it } from 'vitest'
import { supplierList, supplierText } from './supplier'

const carrots = { itemId: 'carrots', name: 'Carrots', unit: 'kg' as const }
const eggs = { itemId: 'eggs', name: 'Eggs', unit: 'tray' as const }
const pechay = { itemId: 'pechay', name: 'Pechay', unit: 'kg' as const }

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
    expect(list.map((line) => [line.name, line.total.toString(), line.replacement.toString()])).toEqual([
      ['Carrots', '4.25', '0.5'],
      ['Eggs', '1', '0'],
      ['Pechay', '0.25', '0.25'],
    ])
  })

  it('copies as one plain line per item', () => {
    expect(supplierText(supplierList(orderLines, replacementLines))).toBe(
      'Carrots — 4.25 kg\nEggs — 1 tray\nPechay — 0.25 kg',
    )
  })

  it('counts lines ordered by the piece at their estimated kg, and their pieces', () => {
    const list = supplierList(
      [
        { ...carrots, quantity: '1.100', orderedPieces: 10 },
        { ...carrots, quantity: '0.500' },
        { ...carrots, quantity: '0.330', orderedPieces: 3 },
        { ...eggs, quantity: '1.000', orderedPieces: null },
      ],
      [{ ...carrots, quantity: '0.250' }],
    )
    expect(list.map((line) => [line.name, line.total.toString(), line.pieces])).toEqual([
      ['Carrots', '2.18', 13],
      ['Eggs', '1', 0],
    ])
    expect(supplierText(list)).toBe('Carrots — 2.18 kg\nEggs — 1 tray')
  })

  it('is empty with no orders', () => {
    expect(supplierList([], [])).toEqual([])
    expect(supplierText([])).toBe('')
  })
})
