'use server'

import { refresh } from 'next/cache'
import { Prisma } from '@/generated/prisma/client'
import { requireOwner } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { checkPhoto, type PhotoType } from '@/lib/item-photo'
import { orderInputSchema, type OrderInput, type SaveOrderResult } from '@/lib/orders'
import { deletePhoto, newPhotoKey, uploadPhoto } from '@/lib/r2'
import { saveOrder, weekForOrder } from '@/lib/save-order'
import { newSukiToken } from '@/lib/suki-token'
import { formatManila, isOrderingOpen, nextCutoff } from '@/lib/time'
import { itemSchema, sukiSchema, weekPricesSchema, type SukiInput, type WeekPricesInput } from './schemas'

export type ActionResult = { ok: true } | { ok: false; error: string; field?: 'name' | 'photo' }

/** Creating a week: its id, so the page can go to its prices. */
export type CreateWeekResult = { ok: true; weekId: string } | { ok: false; error: string }

function isUniqueViolation(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002'
}

/**
 * Starts the next weekly cycle, with orders closing the coming Saturday 4:00 PM
 * Manila time. Only one week takes orders at a time, so the latest week's
 * ordering must have closed first. The caller then opens the new week's prices.
 */
export async function createNextWeek(): Promise<CreateWeekResult> {
  await requireOwner()

  const now = new Date()
  const latest = await prisma.week.findFirst({ orderBy: { cutoffAt: 'desc' } })
  if (latest && isOrderingOpen(latest, now)) {
    return {
      ok: false,
      error: `Orders for the current week are open until ${formatManila(latest.cutoffAt)}. Create the next week after that.`,
    }
  }

  let weekId: string
  try {
    const week = await prisma.week.create({ data: { cutoffAt: nextCutoff(now) } })
    weekId = week.id
  } catch (error) {
    if (isUniqueViolation(error)) return { ok: false, error: 'That week has already been created.' }
    throw error
  }

  refresh()
  return { ok: true, weekId }
}

/**
 * Creates an item, or updates it when `id` is given. `form` is built by itemFormData:
 * the item's fields, plus a new photo to upload or a request to remove the current one.
 */
export async function saveItem(id: string | null, form: FormData): Promise<ActionResult> {
  await requireOwner()

  const parsed = itemSchema.safeParse({
    name: form.get('name'),
    unit: form.get('unit'),
    active: form.get('active') === 'true',
  })
  if (!parsed.success) return { ok: false, error: 'Check the item details and try again.' }
  const data = parsed.data

  // Everything is checked before anything is stored.
  const file = form.get('photo')
  let photo: { bytes: Uint8Array; type: PhotoType } | null = null
  if (file !== null) {
    if (!(file instanceof File)) return { ok: false, error: 'Choose a photo to upload.', field: 'photo' }
    const checked = await checkPhoto(file)
    if (!checked.ok) return { ok: false, error: checked.error, field: 'photo' }
    photo = checked
  }

  const existing = id
    ? await prisma.item.findUnique({ where: { id }, select: { photoKey: true } })
    : null
  if (id && !existing) return { ok: false, error: 'This item no longer exists.' }

  // A new photo is uploaded before the item points at it. undefined leaves the photo as it is.
  let photoKey: string | null | undefined = form.get('removePhoto') === 'true' ? null : undefined
  if (photo) {
    photoKey = newPhotoKey(photo.type)
    try {
      await uploadPhoto(photoKey, photo.bytes, photo.type)
    } catch (error) {
      const reason = error instanceof Error ? `${error.name}: ${error.message}` : 'unknown error'
      console.error(`Could not upload photo to R2 (${reason}).`)
      return { ok: false, error: 'Could not upload the photo. Try again.', field: 'photo' }
    }
  }

  try {
    if (id) await prisma.item.update({ where: { id }, data: { ...data, photoKey } })
    else await prisma.item.create({ data: { ...data, photoKey } })
  } catch (error) {
    // The item was not saved, so nothing uses the photo just uploaded.
    if (photo && photoKey) await deletePhoto(photoKey)
    if (isUniqueViolation(error)) {
      return { ok: false, error: `An item named "${data.name}" already exists.`, field: 'name' }
    }
    throw error
  }

  // Replaced or removed: the old photo is no longer used by any item.
  const oldKey = existing?.photoKey
  if (oldKey && photoKey !== undefined && photoKey !== oldKey) await deletePhoto(oldKey)

  refresh()
  return { ok: true }
}

/** Sets each item's price for the week. A blank price takes the item off sale that week. */
export async function saveWeekPrices(input: WeekPricesInput): Promise<ActionResult> {
  await requireOwner()

  const parsed = weekPricesSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: 'Check the highlighted prices and try again.' }
  const { weekId, prices } = parsed.data

  const week = await prisma.week.findUnique({ where: { id: weekId }, select: { id: true } })
  if (!week) return { ok: false, error: 'This week no longer exists.' }

  const entries = Object.entries(prices)
  const offSale = entries.filter(([, price]) => price === '').map(([itemId]) => itemId)
  const onSale = entries.filter(([, price]) => price !== '')

  // Prices go to Postgres as decimal strings, never as JS numbers.
  await prisma.$transaction([
    prisma.weekPrice.deleteMany({ where: { weekId, itemId: { in: offSale } } }),
    ...onSale.map(([itemId, unitPrice]) =>
      prisma.weekPrice.upsert({
        where: { weekId_itemId: { weekId, itemId } },
        create: { weekId, itemId, unitPrice },
        update: { unitPrice },
      }),
    ),
  ])

  refresh()
  return { ok: true }
}

/** Adds a suki with a new order link, or updates the suki's name and note when `id` is given. */
export async function saveSuki(id: string | null, input: SukiInput): Promise<ActionResult> {
  await requireOwner()

  const parsed = sukiSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: 'Check the suki’s details and try again.' }
  const data = { name: parsed.data.name, note: parsed.data.note || null }

  if (id) {
    const { count } = await prisma.suki.updateMany({ where: { id }, data })
    if (count === 0) return { ok: false, error: 'This suki no longer exists.' }
  } else {
    await prisma.suki.create({ data: { ...data, token: newSukiToken() } })
  }

  refresh()
  return { ok: true }
}

/** Gives a suki a new order link. Their old link stops working at once. */
export async function newSukiLink(id: string): Promise<ActionResult> {
  await requireOwner()

  const { count } = await prisma.suki.updateMany({ where: { id }, data: { token: newSukiToken() } })
  if (count === 0) return { ok: false, error: 'This suki no longer exists.' }

  refresh()
  return { ok: true }
}

/**
 * Adds or changes a suki's order for any week, before or after its cutoff. Saved
 * after the cutoff, the order is marked pahabol (a late order).
 */
export async function saveOwnerOrder(sukiId: string, input: OrderInput): Promise<SaveOrderResult> {
  await requireOwner()
  const now = new Date()

  const parsed = orderInputSchema.safeParse(input)
  if (!parsed.success) {
    const noteIssue = parsed.error.issues.find((issue) => issue.path[0] === 'note')
    return { ok: false, error: noteIssue?.message ?? 'Check the order and try again.' }
  }

  const [week, suki] = await Promise.all([
    prisma.week.findUnique({ where: { id: parsed.data.weekId }, select: weekForOrder }),
    prisma.suki.findUnique({ where: { id: sukiId }, select: { id: true } }),
  ])
  if (!week) return { ok: false, error: 'This week no longer exists.' }
  if (!suki) return { ok: false, error: 'This suki no longer exists.' }

  const result = await saveOrder({ by: 'owner', week, sukiId: suki.id, input: parsed.data, now })
  if (result.ok) refresh()
  return result
}
