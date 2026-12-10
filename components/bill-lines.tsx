import { CircleCheckIcon } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import type { BillAmounts } from '@/lib/bills/bills'
import { formatPeso } from '@/lib/core/money'
import { formatQuantity } from '@/lib/core/quantity'
import { formatManila } from '@/lib/core/time'
import { cn } from '@/lib/core/utils'
import { formatPieces } from '@/lib/items/pieces'

/**
 * A bill's lines, read-only: each item at its packed quantity × price and its amount,
 * items not available at ₱0.00, then replacement lines at ₱0.00 with their notes, and
 * the total. A line ordered by the piece is billed on its packed kg and notes the pieces
 * ordered. Shown to the suki on their bill link and to the owner in admin.
 */
export function BillLines({ amounts, className }: { amounts: BillAmounts; className?: string }) {
  return (
    <div className={className}>
      <ul className="divide-y">
        {amounts.lines.map((line) => (
          <li key={line.itemId} className="flex items-start gap-3 py-3">
            <div className="min-w-0 flex-1">
              <p className={cn('font-medium break-words', !line.available && 'text-muted-foreground')}>{line.name}</p>
              <p className="text-muted-foreground">
                {!line.available ? (
                  <>
                    Not available · ordered{' '}
                    {line.orderedPieces ? formatPieces(line.orderedPieces) : formatQuantity(line.ordered, line.unit)}
                  </>
                ) : (
                  <>
                    {formatQuantity(line.packed, line.unit)}
                    {line.unitPrice !== null ? ` × ${formatPeso(line.unitPrice)}` : ' · no price this week'}
                    {line.orderedPieces
                      ? ` (ordered ${formatPieces(line.orderedPieces)})`
                      : line.changed && ` · ordered ${formatQuantity(line.ordered, line.unit)}`}
                  </>
                )}
              </p>
            </div>
            <span className={cn('tabular-nums', !line.available && 'text-muted-foreground')}>
              {formatPeso(line.total)}
            </span>
          </li>
        ))}
        {amounts.replacements.map((replacement) => (
          <li key={replacement.id} className="flex items-start gap-3 py-3">
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-2 font-medium break-words">
                {replacement.name}
                <Badge variant="soft">Replacement</Badge>
              </p>
              <p className="text-muted-foreground">
                {formatQuantity(replacement.quantity, replacement.unit)} · {replacement.note}
              </p>
            </div>
            <span className="tabular-nums">{formatPeso(replacement.total)}</span>
          </li>
        ))}
      </ul>
      <div className="flex items-baseline justify-between gap-4 border-t py-3">
        <span className="font-medium">Total</span>
        <span className="text-lg font-semibold tabular-nums">{formatPeso(amounts.total)}</span>
      </div>
    </div>
  )
}

/** Whether a bill is paid, and on which day (Manila time). */
export function PaidStatus({ paidAt }: { paidAt: Date | null }) {
  if (!paidAt) return <Badge variant="outline">Unpaid</Badge>
  return (
    <Badge variant="soft">
      <CircleCheckIcon aria-hidden />
      Paid {formatPaidDate(paidAt)}
    </Badge>
  )
}

/** The day a bill was paid, in Manila, e.g. "Dec 14, 2026". */
export function formatPaidDate(paidAt: Date): string {
  return formatManila(paidAt, 'MMM d, yyyy')
}
