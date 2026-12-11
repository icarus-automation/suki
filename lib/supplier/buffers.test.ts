import { describe, expect, it } from 'vitest'
import { bufferStorageKey, parseBuffer, readBufferTexts, writeBufferTexts } from './buffers'

describe('bufferStorageKey', () => {
  it('keeps each week’s buffers apart', () => {
    expect(bufferStorageKey('week-1')).toBe('suki:supplier-buffers:week-1')
    expect(bufferStorageKey('week-1')).not.toBe(bufferStorageKey('week-2'))
  })
})

describe('readBufferTexts and writeBufferTexts', () => {
  it('round-trips buffers as typed', () => {
    const texts = { carrots: '0.5', upo: '2', kalabasa: '0.' }
    expect(readBufferTexts(writeBufferTexts(texts))).toEqual(texts)
  })

  it('leaves out blank buffers, and stores nothing once all are blank', () => {
    expect(writeBufferTexts({ carrots: '0.5', upo: '', eggs: '  ' })).toBe('{"carrots":"0.5"}')
    expect(writeBufferTexts({ upo: '' })).toBeNull()
    expect(writeBufferTexts({})).toBeNull()
  })

  it('reads nothing stored as no buffers', () => {
    expect(readBufferTexts(null)).toEqual({})
    expect(readBufferTexts('')).toEqual({})
  })

  it.each(['not json', '[1,2]', '"0.5"', 'null', '42'])('reads a damaged value, %j, as no buffers', (stored) => {
    expect(readBufferTexts(stored)).toEqual({})
  })

  it('drops entries that are not text', () => {
    expect(readBufferTexts('{"carrots":"0.5","upo":2,"eggs":null}')).toEqual({ carrots: '0.5' })
  })
})

describe('parseBuffer', () => {
  function buffer(text: string, unit: 'kg' | 'piece' | 'tray') {
    const result = parseBuffer(text, unit)
    return result.ok ? result.quantity.toString() : { error: result.error }
  }

  it('reads the buffer in the item’s unit, blank as none', () => {
    expect(buffer('0.5', 'kg')).toBe('0.5')
    expect(buffer('0.125', 'kg')).toBe('0.125')
    expect(buffer('2', 'piece')).toBe('2')
    expect(buffer('1', 'tray')).toBe('1')
    expect(buffer('', 'kg')).toBe('0')
  })

  it('turns away amounts that cannot be bought', () => {
    expect(buffer('0.5', 'piece')).toEqual({ error: 'Buy whole pieces.' })
    expect(buffer('abc', 'kg')).toEqual({ error: 'Enter kilos like 0.5 or 1.25.' })
  })
})
