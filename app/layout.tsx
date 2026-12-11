import type { Metadata } from 'next'
import { ClerkProvider } from '@clerk/nextjs'
import { DM_Sans } from 'next/font/google'
import { Toaster } from '@/components/ui/sonner'
import { appUrl } from '@/lib/share/share'
import './globals.css'

const dmSans = DM_Sans({
  variable: '--font-sans',
  subsets: ['latin'],
})

export const metadata: Metadata = {
  // Makes link-preview images absolute https:// links, as Messenger and Viber require (lib/share).
  metadataBase: appUrl(),
  title: { default: 'Suki', template: '%s · Suki' },
  description: 'Weekly produce prices.',
}

// Clerk scales its larger corners up from borderRadius, so the boxes are pinned
// to the theme radius too: every corner stays the one radius in app/globals.css.
const themeRadius = { borderRadius: 'var(--radius)' }

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={`${dmSans.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <ClerkProvider
          afterSignOutUrl="/sign-in"
          appearance={{
            cssLayerName: 'clerk',
            // The brand colors, font and radius defined once in app/globals.css.
            variables: {
              colorPrimary: 'var(--primary)',
              colorPrimaryForeground: 'var(--primary-foreground)',
              colorRing: 'var(--ring)',
              fontFamily: 'var(--font-sans)',
              borderRadius: 'var(--radius)',
            },
            elements: {
              cardBox: themeRadius,
              card: themeRadius,
              // The footer rounds only its bottom corners, under the card.
              footer: { borderEndStartRadius: 'var(--radius)', borderEndEndRadius: 'var(--radius)' },
              popoverBox: themeRadius,
              userButtonPopoverCard: themeRadius,
              // The name beside the avatar in the admin top bar; phones show the avatar only.
              userButtonOuterIdentifier: 'max-sm:hidden',
            },
          }}
        >
          {children}
        </ClerkProvider>
        {/* Feedback for every save, copy and mark. At the top, clear of the order and packing bars at the bottom. */}
        <Toaster position="top-center" />
      </body>
    </html>
  )
}
