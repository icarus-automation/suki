'use client'

import { useTransition, type ComponentProps, type ReactNode } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import type { ActionResult } from './actions'

/**
 * A button that runs one server action, such as reopening an order or marking a bill paid,
 * and shows a toast with how it went. The page refreshes itself on success.
 */
export function ActionButton({
  action,
  children,
  pendingLabel,
  successMessage,
  disabled,
  variant = 'outline',
  size = 'sm',
}: {
  action: () => Promise<ActionResult>
  children: ReactNode
  pendingLabel: string
  /** The toast once it worked, e.g. "Marked paid". */
  successMessage: string
  disabled?: boolean
  variant?: ComponentProps<typeof Button>['variant']
  size?: ComponentProps<typeof Button>['size']
}) {
  const [pending, startTransition] = useTransition()

  function run() {
    startTransition(async () => {
      try {
        const result = await action()
        if (result.ok) toast.success(successMessage)
        else toast.error(result.error)
      } catch {
        toast.error('That didn’t work. Check your connection and try again.')
      }
    })
  }

  return (
    <Button type="button" variant={variant} size={size} disabled={disabled || pending} onClick={run}>
      {pending ? pendingLabel : children}
    </Button>
  )
}
