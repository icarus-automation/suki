import 'server-only'
import { randomBytes } from 'node:crypto'

/**
 * A new secret for a suki's order link, /o/<token>: 128 random bits as 32 hex
 * characters, too many to guess. Stored unique (Suki.token).
 */
export function newSukiToken(): string {
  return randomBytes(16).toString('hex')
}

/** Whether `token` has the shape of one, so anything else is turned away without a lookup. */
export function isSukiToken(token: string): boolean {
  return /^[0-9a-f]{32}$/.test(token)
}
