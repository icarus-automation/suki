import 'server-only'
import { auth } from '@clerk/nextjs/server'

/**
 * The one auth check for admin pages and server actions. Clerk is invite-only
 * with a single account, so being signed in means being the owner.
 * Redirects to /sign-in when signed out.
 */
export async function requireOwner(): Promise<string> {
  const { userId, redirectToSignIn } = await auth()
  if (!userId) return redirectToSignIn()
  return userId
}
