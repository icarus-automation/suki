import { z } from 'zod'
import { Unit } from '@/generated/prisma/enums'
import { parseGramsPerPiece } from '@/lib/items/pieces'

// Shared by the admin forms (client) and their server actions.

export const UNITS = Object.values(Unit)

export type ItemRow = {
  id: string
  name: string
  unit: Unit
  active: boolean
  gramsPerPiece: number | null
  photoUrl: string | null
}

export const itemSchema = z
  .object({
    name: z.string().trim().min(1, 'Enter a name.').max(80, 'Keep the name under 80 characters.'),
    unit: z.enum(Unit),
    active: z.boolean(),
    /** kg items only: estimated grams per piece, as typed. Blank for none. Ignored for other units. */
    gramsPerPiece: z.string().max(20),
  })
  .superRefine((item, context) => {
    if (item.unit !== 'kg') return
    const grams = parseGramsPerPiece(item.gramsPerPiece)
    if (!grams.ok) context.addIssue({ code: 'custom', path: ['gramsPerPiece'], message: grams.error })
  })

export type ItemInput = z.infer<typeof itemSchema>

/** The grams per piece to store for a checked item: null when blank, and always for items not sold by the kg. */
export function itemGramsPerPiece(item: ItemInput): number | null {
  if (item.unit !== 'kg') return null
  const grams = parseGramsPerPiece(item.gramsPerPiece)
  return grams.ok ? grams.grams : null
}

/**
 * The item form as sent to saveItem: the item's fields, plus `photo` (a new photo file)
 * or `removePhoto` ("true"). With neither, the item keeps its photo.
 */
export function itemFormData(input: ItemInput, photo: { replace: File } | 'remove' | 'keep'): FormData {
  const data = new FormData()
  data.set('name', input.name)
  data.set('unit', input.unit)
  data.set('active', String(input.active))
  data.set('gramsPerPiece', input.gramsPerPiece)
  if (photo === 'remove') data.set('removePhoto', 'true')
  else if (photo !== 'keep') data.set('photo', photo.replace)
  return data
}

// Up to 8 digits and 2 decimals, to fit Decimal(10,2). Checked as text, never as a float.
const PRICE = /^\d{1,8}(\.\d{1,2})?$/

export const weekPricesSchema = z.object({
  weekId: z.string().min(1),
  /** Price per unit by item id. Blank means the item is not on sale this week. */
  prices: z.record(
    z.string(),
    z
      .string()
      .trim()
      .refine((price) => price === '' || PRICE.test(price), 'Enter a price like 80 or 80.50.')
      .refine((price) => price === '' || /[1-9]/.test(price), 'Enter a price above ₱0.'),
  ),
})

export type WeekPricesInput = z.infer<typeof weekPricesSchema>

export const SUKI_NOTE_MAX = 500

export type SukiRow = { id: string; name: string; note: string | null; token: string; active: boolean }

export const sukiSchema = z.object({
  name: z.string().trim().min(1, 'Enter a name.').max(80, 'Keep the name under 80 characters.'),
  /** Address, delivery details: anything the owner wants to remember. Blank for none. */
  note: z.string().trim().max(SUKI_NOTE_MAX, `Keep the note under ${SUKI_NOTE_MAX} characters.`),
})

export type SukiInput = z.infer<typeof sukiSchema>
