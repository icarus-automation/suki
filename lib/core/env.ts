// The environment variables the app cannot run without, each with what reads it. Checked once as
// the server starts (instrumentation.ts), so a deployment missing one fails at once, naming it,
// instead of partway through whichever page first needs it.
export const REQUIRED_ENV = [
  // lib/core/db.ts
  'DATABASE_URL',
  // @clerk/nextjs. The sign-in URL keeps sign-in on our own page (app/sign-in), not Clerk's hosted one.
  'NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY',
  'CLERK_SECRET_KEY',
  'NEXT_PUBLIC_CLERK_SIGN_IN_URL',
  // lib/core/r2.ts, for item photos. next.config.ts reads R2_PUBLIC_BASE_URL too.
  'R2_ACCOUNT_ID',
  'R2_ACCESS_KEY_ID',
  'R2_SECRET_ACCESS_KEY',
  'R2_BUCKET',
  'R2_PUBLIC_BASE_URL',
] as const

type Env = Record<string, string | undefined>

/** The required variables that are unset or blank in `env`, in the order of REQUIRED_ENV. */
export function missingEnv(env: Env = process.env): string[] {
  return REQUIRED_ENV.filter((name) => !env[name]?.trim())
}

/**
 * Throws when any required variable is missing, naming each one. The message holds names only,
 * never a value, because it ends up in the deployment's logs.
 */
export function assertRequiredEnv(env: Env = process.env): void {
  const missing = missingEnv(env)
  if (missing.length === 0) return
  throw new Error(
    `Missing required environment variable${missing.length === 1 ? '' : 's'}: ${missing.join(', ')}. ` +
      'Set them where the server runs, then restart or redeploy.',
  )
}
