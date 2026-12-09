import { describe, expect, it } from 'vitest'
import { checkPhoto, PHOTO_MAX_BYTES, photoProblem } from './item-photo'

const JPEG = [0xff, 0xd8, 0xff, 0xe0]
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
const WEBP = [...'RIFF'].map((c) => c.charCodeAt(0)).concat([0, 0, 0, 0], [...'WEBP'].map((c) => c.charCodeAt(0)))

/** A file of `size` bytes that starts with `head`. */
function file(head: number[], { size = 64, name = 'photo', type = '' } = {}) {
  const bytes = new Uint8Array(size)
  bytes.set(head)
  return new File([bytes], name, { type })
}

describe('checkPhoto', () => {
  it.each([
    ['JPG', JPEG, 'image/jpeg'],
    ['PNG', PNG, 'image/png'],
    ['WebP', WEBP, 'image/webp'],
  ])('accepts a %s from its contents', async (_, head, type) => {
    const result = await checkPhoto(file(head))
    expect(result).toMatchObject({ ok: true, type })
  })

  it('goes by the contents, not the name or declared type', async () => {
    const renamed = file(PNG, { name: 'photo.jpg', type: 'image/jpeg' })
    expect(await checkPhoto(renamed)).toMatchObject({ ok: true, type: 'image/png' })
  })

  it('rejects a file that is not an image, whatever it claims to be', async () => {
    const text = new File(['just some text'], 'photo.jpg', { type: 'image/jpeg' })
    expect(await checkPhoto(text)).toEqual({ ok: false, error: 'Choose a JPG, PNG or WebP image.' })
  })

  it('rejects other image types', async () => {
    const gif = file([...'GIF89a'].map((c) => c.charCodeAt(0)), { type: 'image/gif' })
    expect((await checkPhoto(gif)).ok).toBe(false)
  })

  it('rejects an empty file', async () => {
    expect((await checkPhoto(new File([], 'photo.png', { type: 'image/png' }))).ok).toBe(false)
  })

  it('accepts exactly 4 MB and rejects one byte more', async () => {
    expect((await checkPhoto(file(JPEG, { size: PHOTO_MAX_BYTES }))).ok).toBe(true)
    expect(await checkPhoto(file(JPEG, { size: PHOTO_MAX_BYTES + 1 }))).toEqual({
      ok: false,
      error: 'That photo is over 4 MB. Choose a smaller one.',
    })
  })
})

describe('photoProblem', () => {
  it('flags a declared type that is not allowed, and an oversized file', () => {
    expect(photoProblem(file(JPEG, { type: 'image/jpeg' }))).toBeNull()
    expect(photoProblem(file(JPEG, { type: 'application/pdf' }))).toMatch(/JPG, PNG or WebP/)
    expect(photoProblem(file(JPEG, { type: 'image/jpeg', size: PHOTO_MAX_BYTES + 1 }))).toMatch(/over 4 MB/)
  })
})
