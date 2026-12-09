import { assertRequiredEnv } from '@/lib/core/env'

// Next.js calls register() once as each server instance starts, before it serves a request:
// on `next start`, and on each new Vercel function instance. A production server missing a
// required variable fails right there, naming it. `next dev` skips the check, so local
// development runs as before.
export function register() {
  if (process.env.NODE_ENV === 'production') assertRequiredEnv()
}
