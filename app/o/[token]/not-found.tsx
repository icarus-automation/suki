import { LinkIcon } from 'lucide-react'
import { EmptyState } from '@/components/empty-state'

/** An unknown or replaced order link. */
export default function OrderLinkNotFound() {
  return (
    <EmptyState
      className="mb-6"
      icon={<LinkIcon />}
      title="This order link doesn’t work"
      description="It may have been replaced by a new link. Ask us for your current order link."
    />
  )
}
