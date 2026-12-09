import { PlusIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ItemDialog } from './item-dialog'

/** The Items page's main action: in its header, and in the empty list. */
export function AddItemButton() {
  return (
    <ItemDialog trigger={<Button />}>
      <PlusIcon />
      Add item
    </ItemDialog>
  )
}
