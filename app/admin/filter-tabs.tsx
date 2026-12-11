import Link from 'next/link'
import { cn } from '@/lib/core/utils'

export type FilterTab = { label: string; href: string; count: number; current: boolean }

/** Links that split a list in two or more, each with its count, e.g. Active and Archived suki. */
export function FilterTabs({ label, tabs }: { label: string; tabs: FilterTab[] }) {
  return (
    <nav aria-label={label} className="mb-4 flex gap-1">
      {tabs.map((tab) => (
        <Link
          key={tab.label}
          href={tab.href}
          aria-current={tab.current ? 'page' : undefined}
          className={cn(
            'inline-flex h-8 items-center gap-1.5 rounded-md px-3 font-medium transition-colors',
            tab.current ? 'bg-accent text-accent-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
          )}
        >
          {tab.label}
          <span className="font-normal tabular-nums">{tab.count}</span>
        </Link>
      ))}
    </nav>
  )
}
