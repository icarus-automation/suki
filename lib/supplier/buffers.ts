import type { Unit } from '@/generated/prisma/enums'
import { parseQuantity, type ParsedQuantity } from '../core/quantity'

// The pahabol buffer: extra of an item the owner buys on top of the week's orders, for the
// late (pahabol) orders she expects. It is kept in her browser (localStorage), one set per
// week, so a refresh keeps it. It is never saved to the database.

/** Each item's buffer as typed, by item id. Kept as typed, so a half-typed "0." survives a refresh. */
export type BufferTexts = Readonly<Record<string, string>>

/** The localStorage key holding one week's buffers. */
export function bufferStorageKey(weekId: string): string {
  return `suki:supplier-buffers:${weekId}`
}

/** Stored buffers, as read back. Anything that is not a map of texts, such as a damaged value, counts as none. */
export function readBufferTexts(stored: string | null): BufferTexts {
  if (!stored) return {}
  let value: unknown
  try {
    value = JSON.parse(stored)
  } catch {
    return {}
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return {}
  return Object.fromEntries(
    Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === 'string'),
  )
}

/** The buffers to store, without blank ones. Null when none is left, so the key can be removed. */
export function writeBufferTexts(texts: BufferTexts): string | null {
  const kept = Object.entries(texts).filter(([, text]) => text.trim() !== '')
  return kept.length === 0 ? null : JSON.stringify(Object.fromEntries(kept))
}

/** A buffer as typed, in the item's unit: kilos to the gram, whole pieces and trays. Blank is none. */
export function parseBuffer(text: string, unit: Unit): ParsedQuantity {
  return parseQuantity(text, unit, 'buy')
}
