'use client'

import { useEffect, useState } from 'react'
import { ClockIcon } from 'lucide-react'
import { formatCountdown } from '@/lib/core/time'
import { cn } from '@/lib/core/utils'

/**
 * A live countdown to the current week's order cutoff, ticking on the device's clock. It
 * stops at 00:00:00 when the cutoff is reached and then reads Orders closed.
 */
export function CutoffCountdown({
  cutoffAt,
  serverNow,
  cutoffLabel,
}: {
  /** The cutoff, in milliseconds since the epoch. */
  cutoffAt: number
  /** When the server rendered the page: the first render matches the server's HTML. */
  serverNow: number
  /** The cutoff in Manila time, e.g. "Sat, Dec 12, 4:00 PM". */
  cutoffLabel: string
}) {
  const [now, setNow] = useState(serverNow)

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    function tick() {
      const current = Date.now()
      setNow(current)
      const left = cutoffAt - current
      if (left <= 0) return
      // Wake on the cutoff's whole seconds, so 00:00:00 shows right at the cutoff.
      timer = setTimeout(tick, left % 1000 || 1000)
    }
    timer = setTimeout(tick, 0)
    return () => clearTimeout(timer)
  }, [cutoffAt])

  const left = cutoffAt - now
  const closed = left <= 0

  return (
    <div>
      <p className="flex items-center gap-2 text-base">
        <ClockIcon aria-hidden className="size-5 shrink-0 text-primary" />
        {closed ? 'Orders closed' : 'Orders close in'}
      </p>
      <p
        role="timer"
        className={cn(
          'mt-2 text-4xl font-bold tracking-tight tabular-nums',
          closed ? 'text-muted-foreground' : 'text-primary',
        )}
      >
        {formatCountdown(left)}
      </p>
      <p className="mt-2 text-muted-foreground">
        {closed ? 'Closed' : 'Closes'} {cutoffLabel} <span className="whitespace-nowrap">(Manila time)</span>
      </p>
    </div>
  )
}
