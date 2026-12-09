'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ExternalLinkIcon } from 'lucide-react'
import { cn } from '@/lib/core/utils'
import { isActive, NAV } from './nav'

/** The admin nav with the current page highlighted. Suspends until the path is known. */
export function CurrentSidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  return <SidebarNav pathname={usePathname()} onNavigate={onNavigate} />
}

/** The admin nav, grouped into sections. With no pathname, nothing is highlighted. */
export function SidebarNav({ pathname, onNavigate }: { pathname: string | null; onNavigate?: () => void }) {
  return (
    <nav aria-label="Admin" className="flex flex-col gap-6">
      {NAV.map((section) => (
        <div key={section.label} role="group" aria-label={section.label}>
          <p className="mb-1.5 px-3 text-xs font-medium tracking-wider text-muted-foreground uppercase">
            {section.label}
          </p>
          <ul className="flex flex-col gap-0.5">
            {section.items.map((item) => {
              const active = pathname !== null && isActive(item, pathname)
              const Icon = item.icon
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    target={item.external ? '_blank' : undefined}
                    aria-current={active ? 'page' : undefined}
                    onClick={onNavigate}
                    className={cn(
                      'flex h-9 items-center gap-3 rounded-md px-3 font-medium transition-colors',
                      active
                        ? 'bg-sidebar-accent text-sidebar-accent-foreground'
                        : 'text-sidebar-foreground/80 hover:bg-muted hover:text-sidebar-foreground',
                    )}
                  >
                    <Icon
                      aria-hidden
                      className={cn('size-4 shrink-0', active ? 'text-sidebar-accent-foreground' : 'text-muted-foreground')}
                    />
                    <span className="flex-1 truncate">{item.label}</span>
                    {item.external && (
                      <>
                        <ExternalLinkIcon aria-hidden className="size-3.5 text-muted-foreground" />
                        <span className="sr-only">(opens in a new tab)</span>
                      </>
                    )}
                  </Link>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </nav>
  )
}
