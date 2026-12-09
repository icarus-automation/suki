import Link from 'next/link'
import { Suspense } from 'react'
import { UserButton } from '@clerk/nextjs'
import { Wordmark } from '@/components/wordmark'
import { MobileNav } from './mobile-nav'
import { CurrentSidebarNav, SidebarNav } from './sidebar-nav'

export default function AdminLayout({ children }: LayoutProps<'/admin'>) {
  return (
    <div className="flex flex-1 bg-surface">
      {/* The sidebar is fixed from tablet width up; phones open the same nav from the top bar. */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r bg-sidebar md:flex">
        <div className="flex h-14 shrink-0 items-center border-b px-5">
          <Link href="/admin">
            <Wordmark />
          </Link>
        </div>
        <div className="flex-1 overflow-y-auto px-3 py-5">
          {/* The current path is not known while prerendering a week's page: show the nav unhighlighted until it is. */}
          <Suspense fallback={<SidebarNav pathname={null} />}>
            <CurrentSidebarNav />
          </Suspense>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col md:pl-60">
        <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-2 border-b bg-background px-4 md:px-8">
          <MobileNav />
          <Link href="/admin" className="md:hidden">
            <Wordmark />
          </Link>
          <div className="ml-auto flex h-8 items-center">
            <UserButton showName />
          </div>
        </header>
        <main className="flex-1 px-4 py-6 md:px-8 md:py-8">
          <div className="mx-auto w-full max-w-5xl">{children}</div>
        </main>
      </div>
    </div>
  )
}
