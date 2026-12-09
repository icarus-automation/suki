import type { Metadata } from 'next'
import Image from 'next/image'
import { Suspense } from 'react'
import { SignIn } from '@clerk/nextjs'

export const metadata: Metadata = { title: 'Sign in' }

export default function SignInPage() {
  return (
    <div className="flex min-h-svh flex-1">
      {/* Brand panel: the green background shows through if the image is missing. Hidden on phones. */}
      <div className="relative hidden w-1/4 shrink-0 bg-primary md:block">
        <Image src="/login-panel.png" alt="" fill sizes="25vw" className="object-cover" />
      </div>
      <main className="flex flex-1 items-center justify-center p-6">
        {/* <SignIn /> reads the URL to route its steps, so it renders at request time. */}
        <Suspense>
          <SignIn fallbackRedirectUrl="/admin" />
        </Suspense>
      </main>
    </div>
  )
}
