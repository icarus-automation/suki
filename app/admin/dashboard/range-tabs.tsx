'use client'

import { useOptimistic, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { cn } from '@/lib/core/utils'
import { DEFAULT_TREND_RANGE, TREND_RANGES, type TrendRange } from '@/lib/trends/trends'

/**
 * Picks the weeks the dashboard covers: /admin/dashboard?range=<range>. The choice shows at
 * once; the page keeps the weeks it has, dimmed (`data-pending`), until the new ones load.
 * With no value, nothing is picked yet.
 */
export function RangeTabs({ value, disabled }: { value: TrendRange | null; disabled?: boolean }) {
  const router = useRouter()
  const [shown, setShown] = useOptimistic(value)
  const [pending, startTransition] = useTransition()

  function select(range: TrendRange) {
    if (range === shown) return
    startTransition(() => {
      setShown(range)
      router.push(range === DEFAULT_TREND_RANGE ? '/admin/dashboard' : `/admin/dashboard?range=${range}`, {
        scroll: false,
      })
    })
  }

  return (
    <div
      role="group"
      aria-label="Weeks shown"
      aria-busy={pending || undefined}
      data-pending={pending ? '' : undefined}
      className="flex w-full rounded-lg border bg-background p-0.5 sm:w-auto"
    >
      {TREND_RANGES.map((range) => {
        const selected = shown === range.value
        return (
          <button
            key={range.value}
            type="button"
            aria-pressed={selected}
            disabled={disabled}
            onClick={() => select(range.value)}
            className={cn(
              'h-7 flex-1 rounded-md px-3 font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50 sm:flex-none',
              selected ? 'bg-accent text-accent-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
            )}
          >
            {range.label}
          </button>
        )
      })}
    </div>
  )
}
