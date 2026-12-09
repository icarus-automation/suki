import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server'

const isAdminRoute = createRouteMatcher(['/admin(.*)'])

// Sends signed-out visitors to /sign-in before an admin page renders. Admin pages
// and server actions still call requireOwner() themselves (lib/core/auth.ts).
// Everything outside /admin is public and never redirected: the price page (/prices),
// suki order links (/o/<token>) and bill links (/b/<token>), which suki open from
// Messenger without signing in, and the staff schedule (/schedule).
export default clerkMiddleware(async (auth, req) => {
  if (isAdminRoute(req)) await auth.protect()
})

export const config = {
  matcher: [
    // Skip Next.js internals and all static files, unless found in search params
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    // Always run for Clerk's auto-proxy path
    '/__clerk/:path*',
    // Always run for API routes
    '/(api|trpc)(.*)',
  ],
}
