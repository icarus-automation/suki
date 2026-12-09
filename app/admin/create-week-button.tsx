'use client'

import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { PlusIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { createNextWeek } from './actions'

/** Disabled while the current week still takes orders: the next one can be created after it closes. */
export function CreateWeekButton({
  disabled = false,
  label = 'Create next week',
}: {
  disabled?: boolean
  /** Shown on the button. The first week uses a different label from later ones. */
  label?: string
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()

  function create() {
    startTransition(async () => {
      try {
        const result = await createNextWeek()
        if (!result.ok) {
          toast.error(result.error)
          return
        }
        toast.success('Week created')
        // Straight on to the new week's prices.
        router.push(`/admin/weeks/${result.weekId}`)
      } catch {
        toast.error('Could not create the week. Check your connection and try again.')
      }
    })
  }

  return (
    <Button onClick={create} disabled={disabled || pending}>
      <PlusIcon />
      {pending ? 'Creating…' : label}
    </Button>
  )
}
