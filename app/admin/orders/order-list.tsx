'use client'

import { useState, type ReactNode } from 'react'
import { ChevronDownIcon, ChevronsDownUpIcon, ChevronsUpDownIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'

export type OrderListEntry = {
  id: string
  /** The row while collapsed. It sits inside the row's button, so it is spans, not blocks. */
  summary: ReactNode
  /** What the row opens to. */
  details: ReactNode
}

/**
 * A week's orders, each collapsed to one row that opens when clicked. Any number can be
 * open at once, and Expand all / Collapse all opens or closes every one. `heading` sits
 * beside that toggle, above the list.
 */
export function OrderList({ heading, orders }: { heading: ReactNode; orders: OrderListEntry[] }) {
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set())
  const allOpen = orders.every((order) => open.has(order.id))

  function setOrderOpen(id: string, isOpen: boolean) {
    setOpen((current) => {
      const next = new Set(current)
      if (isOpen) next.add(id)
      else next.delete(id)
      return next
    })
  }

  return (
    <>
      <div className="flex items-center justify-between gap-3">
        {heading}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => setOpen(allOpen ? new Set() : new Set(orders.map((order) => order.id)))}
        >
          {allOpen ? <ChevronsDownUpIcon /> : <ChevronsUpDownIcon />}
          {allOpen ? 'Collapse all' : 'Expand all'}
        </Button>
      </div>
      <ul className="space-y-3">
        {orders.map((order) => (
          <li key={order.id}>
            <Collapsible
              open={open.has(order.id)}
              onOpenChange={(isOpen) => setOrderOpen(order.id, isOpen)}
              className="overflow-hidden rounded-lg border bg-card"
            >
              <CollapsibleTrigger className="group flex w-full items-start gap-3 px-4 py-3 text-left transition-colors outline-none hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset">
                {order.summary}
                <ChevronDownIcon
                  aria-hidden
                  className="mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform group-data-[panel-open]:rotate-180"
                />
              </CollapsibleTrigger>
              <CollapsibleContent className="h-(--collapsible-panel-height) overflow-hidden transition-[height] duration-200 ease-out data-[ending-style]:h-0 data-[starting-style]:h-0 motion-reduce:transition-none">
                <div className="border-t">{order.details}</div>
              </CollapsibleContent>
            </Collapsible>
          </li>
        ))}
      </ul>
    </>
  )
}
