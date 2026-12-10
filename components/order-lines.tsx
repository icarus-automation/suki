import type { Unit } from '@/generated/prisma/enums'
import { ItemThumb } from '@/components/item-thumb'
import { formatPeso, lineTotal, type DecimalValue } from '@/lib/core/money'
import { formatQuantity } from '@/lib/core/quantity'
import { cn } from '@/lib/core/utils'
import { formatPieceOrder } from '@/lib/items/pieces'

export type OrderLineView = {
  itemId: string
  name: string
  unit: Unit
  /** For a line ordered by the piece: their estimated kg. */
  quantity: DecimalValue
  /** For a kg item ordered by the piece: how many pieces. */
  orderedPieces?: number | null
  /** This week's price per unit, or null if the item is no longer on sale. */
  unitPrice: DecimalValue | null
  /** Set to show the item's photo or letter beside it. */
  photoUrl?: string | null
}

/**
 * An order's lines, read-only: each item, how much, and its estimated amount. A line
 * ordered by the piece shows the pieces and their estimated kg, priced per kg.
 */
export function OrderLines({ lines, className }: { lines: OrderLineView[]; className?: string }) {
  return (
    <ul className={cn('divide-y', className)}>
      {lines.map((line) => (
        <li key={line.itemId} className="flex items-center gap-3 py-2">
          {line.photoUrl !== undefined && <ItemThumb name={line.name} photoUrl={line.photoUrl} />}
          <div className="min-w-0 flex-1">
            <p className="font-medium break-words">{line.name}</p>
            <p className="text-muted-foreground">
              {line.orderedPieces
                ? formatPieceOrder(line.orderedPieces, line.quantity)
                : formatQuantity(line.quantity, line.unit)}
              {line.unitPrice !== null
                ? ` × ${formatPeso(line.unitPrice)}${line.orderedPieces ? `/${line.unit}` : ''}`
                : ' · no longer on sale'}
            </p>
          </div>
          <span className="tabular-nums">
            {line.unitPrice !== null ? formatPeso(lineTotal(line.quantity, line.unitPrice)) : 'No price'}
          </span>
        </li>
      ))}
    </ul>
  )
}
