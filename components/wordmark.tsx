import { cn } from '@/lib/core/utils'

/** The Suki text wordmark, in place of a logo. */
export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn('font-heading text-xl font-bold tracking-tight text-primary', className)}>Suki</span>
  )
}
