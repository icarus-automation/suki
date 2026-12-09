'use client'

import type { ComponentProps, ReactNode } from 'react'
import { CopyIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'

/** Copies with a hidden text box, where the clipboard API is not available (outside https). */
function copyWithTextArea(text: string): boolean {
  const area = document.createElement('textarea')
  area.value = text
  area.setAttribute('readonly', '')
  area.style.position = 'fixed'
  area.style.opacity = '0'
  document.body.append(area)
  area.select()
  try {
    return document.execCommand('copy')
  } catch {
    return false
  } finally {
    area.remove()
  }
}

/**
 * Copies text, ready to paste into Messenger: `text` as is, or a page of this site as a full
 * link (`path`, e.g. "/b/<token>"). A toast says when it is copied.
 */
export function CopyButton({
  text,
  path,
  children,
  copiedMessage,
  size = 'sm',
  variant = 'outline',
}: {
  text?: string
  path?: string
  /** The button's label. */
  children: ReactNode
  /** The toast once copied, e.g. "Bill link copied". */
  copiedMessage: string
  size?: ComponentProps<typeof Button>['size']
  variant?: ComponentProps<typeof Button>['variant']
}) {
  async function copy() {
    const value = path === undefined ? (text ?? '') : new URL(path, window.location.origin).href
    try {
      await navigator.clipboard.writeText(value)
      toast.success(copiedMessage)
    } catch {
      if (copyWithTextArea(value)) toast.success(copiedMessage)
      // No clipboard access at all: show it to copy by hand.
      else window.prompt('Copy this text.', value)
    }
  }

  return (
    <Button type="button" variant={variant} size={size} onClick={copy}>
      <CopyIcon />
      {children}
    </Button>
  )
}
