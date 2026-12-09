import { Badge } from '@/components/ui/badge'

/** Whether a week still takes orders. */
export function WeekStatus({ open }: { open: boolean }) {
  return open ? <Badge variant="soft">Open</Badge> : <Badge variant="secondary">Closed</Badge>
}
