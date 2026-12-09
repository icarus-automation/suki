// Rules for item photos, shared by the item form (a quick check before uploading)
// and the server action (the check that counts, made from the file's contents).

export const PHOTO_MAX_BYTES = 4 * 1024 * 1024

export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const
export type PhotoType = (typeof PHOTO_TYPES)[number]

/** For the file input's accept attribute. */
export const PHOTO_ACCEPT = PHOTO_TYPES.join(',')
export const PHOTO_HINT = 'JPG, PNG or WebP, up to 4 MB.'

export const PHOTO_EXTENSIONS: Record<PhotoType, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
}

const WRONG_TYPE = 'Choose a JPG, PNG or WebP image.'
const TOO_LARGE = 'That photo is over 4 MB. Choose a smaller one.'

/** A quick check in the browser from what the file claims to be. The server checks again. */
export function photoProblem(file: File): string | null {
  if (!(PHOTO_TYPES as readonly string[]).includes(file.type)) return WRONG_TYPE
  if (file.size > PHOTO_MAX_BYTES) return TOO_LARGE
  return null
}

function startsWith(bytes: Uint8Array, signature: readonly number[], offset = 0) {
  return signature.every((byte, i) => bytes[offset + i] === byte)
}

const ascii = (text: string) => [...text].map((char) => char.charCodeAt(0))

/** The image type from the file's first bytes. A file's name and declared type can be anything. */
export function sniffPhotoType(bytes: Uint8Array): PhotoType | null {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return 'image/jpeg'
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png'
  if (startsWith(bytes, ascii('RIFF')) && startsWith(bytes, ascii('WEBP'), 8)) return 'image/webp'
  return null
}

export type CheckedPhoto = { ok: true; bytes: Uint8Array; type: PhotoType } | { ok: false; error: string }

/** Reads an uploaded photo, accepting only a JPG, PNG or WebP image of at most 4 MB. */
export async function checkPhoto(file: File): Promise<CheckedPhoto> {
  // The size is checked before reading, so an oversized file is never loaded.
  if (file.size > PHOTO_MAX_BYTES) return { ok: false, error: TOO_LARGE }
  const bytes = new Uint8Array(await file.arrayBuffer())
  const type = sniffPhotoType(bytes)
  if (!type) return { ok: false, error: WRONG_TYPE }
  return { ok: true, bytes, type }
}
