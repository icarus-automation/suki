import { LinkIcon } from 'lucide-react'
import { EmptyState } from '@/components/empty-state'

/** An unknown bill link. */
export default function BillLinkNotFound() {
  return (
    <EmptyState
      icon={<LinkIcon />}
      title="This bill link doesn’t work"
      description="Check that the whole link was copied, or ask us to send it again."
    />
  )
}
