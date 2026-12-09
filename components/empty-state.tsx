import type { ReactNode } from 'react'
import { cn } from '@/lib/core/utils'

/** What an empty list shows instead: a short line and the main action. */
export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: ReactNode
  title: ReactNode
  description?: ReactNode
  action?: ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center rounded-lg border border-dashed bg-card px-6 py-12 text-center',
        className,
      )}
    >
      {icon && (
        <div
          aria-hidden
          className="mb-4 flex size-11 items-center justify-center rounded-lg bg-accent text-primary [&_svg]:size-5"
        >
          {icon}
        </div>
      )}
      <p className="font-heading text-base font-semibold">{title}</p>
      {description && <p className="mt-1 max-w-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}
