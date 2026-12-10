import { describe, expect, it } from 'vitest'
import {
  estimateKg,
  formatPieceOrder,
  formatPieces,
  parseGramsPerPiece,
  pieceGrams,
  piecesPerKgLabel,
  switchAmount,
} from './pieces'

describe('parseGramsPerPiece', () => {
  it('reads whole grams, and blank as none', () => {
    expect(parseGramsPerPiece('110')).toEqual({ ok: true, grams: 110 })
    expect(parseGramsPerPiece(' 90 ')).toEqual({ ok: true, grams: 90 })
    expect(parseGramsPerPiece('9999')).toEqual({ ok: true, grams: 9999 })
    expect(parseGramsPerPiece('')).toEqual({ ok: true, grams: null })
    expect(parseGramsPerPiece('  ')).toEqual({ ok: true, grams: null })
  })

  it.each(['110.5', '-110', '1e2', 'abc', '1,000', '0.1'])('rejects %j', (text) => {
    expect(parseGramsPerPiece(text)).toEqual({ ok: false, error: 'Enter whole grams, like 110.' })
  })

  it('rejects 0 and more than 9999 g', () => {
    expect(parseGramsPerPiece('0')).toEqual({ ok: false, error: 'Enter grams above 0, or leave it blank.' })
    expect(parseGramsPerPiece('10000')).toEqual({ ok: false, error: 'Enter 9999 g or less.' })
  })
})

describe('pieceGrams', () => {
  it('is set only for a kg item with grams per piece', () => {
    expect(pieceGrams({ unit: 'kg', gramsPerPiece: 110 })).toBe(110)
    expect(pieceGrams({ unit: 'kg', gramsPerPiece: null })).toBeNull()
    expect(pieceGrams({ unit: 'piece', gramsPerPiece: 110 })).toBeNull()
  })
})

describe('estimateKg', () => {
  it('is pieces × grams per piece, in kg to the gram', () => {
    expect(estimateKg(3, 180).toString()).toBe('0.54')
    expect(estimateKg('10', 110).toString()).toBe('1.1')
    expect(estimateKg(3, 200).toFixed(3)).toBe('0.600')
    expect(estimateKg(7, 125).toString()).toBe('0.875')
    expect(estimateKg(999, 9999).toString()).toBe('9989.001')
  })
})

describe('piecesPerKgLabel', () => {
  it('turns grams per piece into pieces per kg', () => {
    expect(piecesPerKgLabel(110)).toBe('≈ 9.1 pcs/kg')
    expect(piecesPerKgLabel(125)).toBe('≈ 8 pcs/kg')
    expect(piecesPerKgLabel(90)).toBe('≈ 11 pcs/kg')
    expect(piecesPerKgLabel(400)).toBe('≈ 2.5 pcs/kg')
    expect(piecesPerKgLabel(1000)).toBe('≈ 1 pc/kg')
  })

  it('gives a piece heavier than a kilo in kg', () => {
    expect(piecesPerKgLabel(1500)).toBe('≈ 1.5 kg per piece')
  })
})

describe('formatPieces and formatPieceOrder', () => {
  it('shows pieces short, with the estimated kg', () => {
    expect(formatPieces(1)).toBe('1 pc')
    expect(formatPieces(3)).toBe('3 pcs')
    expect(formatPieceOrder(3, '0.540')).toBe('3 pcs (≈ 0.54 kg)')
  })
})

describe('switchAmount', () => {
  it('turns kilos into about as many pieces, at least one', () => {
    expect(switchAmount('0.5', true, 110)).toBe('5')
    expect(switchAmount('1', true, 200)).toBe('5')
    expect(switchAmount('0.25', true, 1500)).toBe('1')
  })

  it('turns pieces into the nearest 0.25 kg, at least 0.25', () => {
    expect(switchAmount('5', false, 110)).toBe('0.5')
    expect(switchAmount('3', false, 200)).toBe('0.5')
    expect(switchAmount('1', false, 90)).toBe('0.25')
  })

  it('leaves nothing, and what cannot be read, blank', () => {
    expect(switchAmount('', true, 110)).toBe('')
    expect(switchAmount('0', false, 110)).toBe('')
    expect(switchAmount('abc', true, 110)).toBe('')
    expect(switchAmount('1.5', false, 110)).toBe('')
  })
})
