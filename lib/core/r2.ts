import 'server-only'
import { randomUUID } from 'node:crypto'
import { DeleteObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3'
import { PHOTO_EXTENSIONS, type PhotoType } from '../items/item-photo'

// Item photos live in a Cloudflare R2 bucket, reached through its S3-compatible API.
// The database stores only each photo's object key; the public URL is built from it.

function env(name: string): string {
  const value = process.env[name]
  if (!value) throw new Error(`${name} is not set.`)
  return value
}

let client: S3Client | undefined

function r2(): S3Client {
  client ??= new S3Client({
    region: 'auto',
    endpoint: `https://${env('R2_ACCOUNT_ID')}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: env('R2_ACCESS_KEY_ID'),
      secretAccessKey: env('R2_SECRET_ACCESS_KEY'),
    },
    // Send and check checksums only where S3 requires them, which R2 handles reliably.
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
  })
  return client
}

/**
 * A new, never-reused key for an item photo. Because a key's contents never change,
 * the photo can be cached for good; replacing a photo uploads it under a new key.
 */
export function newPhotoKey(type: PhotoType): string {
  return `items/${randomUUID()}.${PHOTO_EXTENSIONS[type]}`
}

export async function uploadPhoto(key: string, bytes: Uint8Array, type: PhotoType): Promise<void> {
  await r2().send(
    new PutObjectCommand({
      Bucket: env('R2_BUCKET'),
      Key: key,
      Body: bytes,
      ContentType: type,
      CacheControl: 'public, max-age=31536000, immutable',
    }),
  )
}

/** Deletes a photo. A failure is logged and otherwise ignored: at worst the object is left unused. */
export async function deletePhoto(key: string): Promise<void> {
  try {
    await r2().send(new DeleteObjectCommand({ Bucket: env('R2_BUCKET'), Key: key }))
  } catch (error) {
    // Name and message only: never the request, which carries signed headers.
    const reason = error instanceof Error ? `${error.name}: ${error.message}` : 'unknown error'
    console.error(`Could not delete photo ${key} from R2 (${reason}).`)
  }
}

/** The public URL of a photo, or null when the item has none. */
export function photoUrl(key: string | null): string | null {
  if (!key) return null
  return new URL(key, `${env('R2_PUBLIC_BASE_URL').replace(/\/+$/, '')}/`).href
}
