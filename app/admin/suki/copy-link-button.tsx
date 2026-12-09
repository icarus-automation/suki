'use client'

import { useSyncExternalStore, type ComponentProps } from 'react'
import { CopyButton } from '@/components/copy-button'

/** The full address of a suki's order link, on this site. */
function orderLink(origin: string, token: string): string {
  return new URL(`/o/${token}`, origin).href
}

const noSubscribe = () => () => {}

/** The suki's order link, for showing. Empty while rendering on the server, which doesn't know the site's address. */
export function useOrderLink(token: string): string {
  const origin = useSyncExternalStore(
    noSubscribe,
    () => window.location.origin,
    () => '',
  )
  return origin && orderLink(origin, token)
}

/** Copies a suki's order link, ready to paste into Messenger. */
export function CopyLinkButton({
  token,
  size = 'sm',
}: {
  token: string
  size?: ComponentProps<typeof CopyButton>['size']
}) {
  return (
    <CopyButton path={`/o/${token}`} size={size} copiedMessage="Order link copied">
      Copy link
    </CopyButton>
  )
}
