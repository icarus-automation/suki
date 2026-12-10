'use client'

import { useState, useTransition, type FormEvent, type ReactNode } from 'react'
import { PackageCheckIcon, Undo2Icon } from 'lucide-react'
import { toast } from 'sonner'
import type { Unit } from '@/generated/prisma/enums'
import { ItemThumb } from '@/components/item-thumb'
import { QuantityStepper } from '@/components/quantity-stepper'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { formatPeso, lineTotal, sumLines } from '@/lib/core/money'
import { parsePackedQuantity } from '@/lib/packing/packing'
import { formatQuantity, unitName } from '@/lib/core/quantity'
import { cn } from '@/lib/core/utils'
import { formatPieceOrder } from '@/lib/items/pieces'
import { savePacking } from './actions'

/** An order line to pack. Quantities and the price are decimal strings. */
export type PackingLine = {
  itemId: string
  name: string
  unit: Unit
  /** For a line ordered by the piece: their estimated kg. */
  ordered: string
  /** For a kg item ordered by the piece: how many pieces. Null otherwise. */
  orderedPieces: number | null
  /** The amount packed so far: the ordered amount until the owner changes it. */
  packed: string
  /** This week's price per unit, or null if the item has no price this week. */
  unitPrice: string | null
  photoUrl: string | null
}

/**
 * Packing one order: every line starts at the ordered amount, and the owner changes only
 * the ones that differ (0 when not available). kg are entered as the scale weighs them, to
 * the gram. A line ordered by the piece starts at its estimated kg, for the owner to replace
 * with the weighed kg. Save keeps the amounts; Mark packed also bills the order.
 * `children` (the replacement lines) shows between the lines and the bar.
 */
export function PackingForm({
  orderId,
  lines,
  children,
}: {
  orderId: string
  lines: PackingLine[]
  children?: ReactNode
}) {
  const [quantities, setQuantities] = useState<Record<string, string>>(() =>
    Object.fromEntries(lines.map((line) => [line.itemId, line.packed])),
  )
  const [problems, setProblems] = useState<Record<string, string>>({})
  const [pending, startTransition] = useTransition()

  const valueOf = (line: PackingLine) => quantities[line.itemId] ?? line.packed
  const parsed = lines.map((line) => ({ line, parsed: parsePackedQuantity(valueOf(line), line.unit) }))
  const total = sumLines(
    parsed.flatMap(({ line, parsed }) =>
      parsed.ok && line.unitPrice !== null ? [lineTotal(parsed.quantity, line.unitPrice)] : [],
    ),
  )
  // Whether any amount differs, by value, from the one stored. Once a save refreshes `lines`, none does.
  const changed = parsed.some(({ line, parsed }) => !parsed.ok || !parsed.quantity.equals(line.packed))

  function setQuantity(itemId: string, value: string) {
    setQuantities((current) => ({ ...current, [itemId]: value }))
    setProblems((current) => {
      const next = { ...current }
      delete next[itemId]
      return next
    })
  }

  function checkQuantity(line: PackingLine) {
    const result = parsePackedQuantity(valueOf(line), line.unit)
    if (!result.ok) setProblems((current) => ({ ...current, [line.itemId]: result.error }))
  }

  function save(markPacked: boolean) {
    const found = Object.fromEntries(
      parsed.flatMap(({ line, parsed }) => (parsed.ok ? [] : [[line.itemId, parsed.error]])),
    )
    setProblems(found)
    if (Object.keys(found).length > 0) {
      toast.error('Check the highlighted amounts.')
      return
    }

    const input = { quantities: Object.fromEntries(lines.map((line) => [line.itemId, valueOf(line)])) }
    startTransition(async () => {
      try {
        const result = await savePacking(orderId, input, markPacked)
        if (result.ok) {
          // Marked packed: the page now shows the packed order and its bill instead of this form.
          if (markPacked) toast.success('Order packed', { description: 'You can send the bill.' })
          else toast.success('Amounts saved', { description: 'Mark the order packed when you finish packing.' })
        } else {
          setProblems(result.problems ?? {})
          toast.error(result.error)
        }
      } catch {
        toast.error('Could not save the amounts. Check your connection and try again.')
      }
    })
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    save(false)
  }

  return (
    <div className="flex flex-col">
      <form id="packing-form" onSubmit={submit} noValidate aria-label="Packed amounts">
        <ul className="divide-y overflow-hidden rounded-lg border bg-card">
          {lines.map((line) => (
            <PackingRow
              key={line.itemId}
              line={line}
              value={valueOf(line)}
              problem={problems[line.itemId]}
              onChange={(value) => setQuantity(line.itemId, value)}
              onBlur={() => checkQuantity(line)}
            />
          ))}
        </ul>
        <p className="mt-2 px-1 text-muted-foreground">
          Every line starts at the ordered amount. Change only what differs; enter 0 if an item is not available.
          {lines.some((line) => line.orderedPieces !== null) &&
            ' Lines ordered by the piece start at their estimated weight: enter the kg the scale shows.'}
        </p>
      </form>

      {children}

      <div aria-hidden className="min-h-6" />
      <div className="sticky bottom-3 z-10 rounded-lg border bg-background px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-md">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <div className="min-w-0 flex-1">
            <p className="text-muted-foreground">Bill total</p>
            <p className="text-xl font-semibold tabular-nums">{formatPeso(total)}</p>
          </div>
          <div className="flex gap-2">
            {/* Save only once an amount changes. Mark packed saves any changes too, so it is always there. */}
            <Button
              type="submit"
              form="packing-form"
              variant="outline"
              size="lg"
              disabled={pending || !changed}
              className="h-11 px-4"
            >
              Save
            </Button>
            <Button
              type="button"
              size="lg"
              disabled={pending}
              onClick={() => save(true)}
              className="h-11 px-4 text-base"
            >
              <PackageCheckIcon />
              {pending ? 'Saving…' : 'Mark packed'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

function PackingRow({
  line,
  value,
  problem,
  onChange,
  onBlur,
}: {
  line: PackingLine
  value: string
  problem: string | undefined
  onChange: (value: string) => void
  onBlur: () => void
}) {
  const inputId = `packed-${line.itemId}`
  const problemId = `${inputId}-problem`
  const parsed = parsePackedQuantity(value, line.unit)
  const packed = parsed.ok ? parsed.quantity : null
  const notAvailable = packed !== null && packed.isZero()
  const changed = packed !== null && !packed.equals(line.ordered)

  return (
    <li className={cn('flex items-center gap-3 px-4 py-3 transition-colors', changed && 'bg-accent/40')}>
      <ItemThumb name={line.name} photoUrl={line.photoUrl} className="max-sm:hidden" />
      <div className="min-w-0 flex-1">
        <label htmlFor={inputId} className="flex flex-wrap items-center gap-2 text-base font-medium break-words">
          {line.name}
          {notAvailable ? (
            <Badge variant="secondary">Not available</Badge>
          ) : (
            changed && <Badge variant="soft">{line.orderedPieces !== null ? 'Weighed' : 'Changed'}</Badge>
          )}
          <span className="sr-only">, packed {unitName(line.unit, '2')}</span>
        </label>
        <p className="text-muted-foreground">
          Ordered{' '}
          {line.orderedPieces !== null
            ? formatPieceOrder(line.orderedPieces, line.ordered)
            : formatQuantity(line.ordered, line.unit)}
          {line.unitPrice !== null ? ` · ${formatPeso(line.unitPrice)} per ${line.unit}` : ' · no price this week'}
          {packed && !notAvailable && line.unitPrice !== null && (
            <>
              {' · '}
              <span className="font-medium text-foreground tabular-nums">{formatPeso(lineTotal(packed, line.unitPrice))}</span>
            </>
          )}
        </p>
        {problem && (
          <p id={problemId} className="mt-0.5 text-destructive">
            {problem}
          </p>
        )}
        {(changed || problem) && (
          <Button
            type="button"
            variant="link"
            size="xs"
            className="-ml-2 h-auto py-0.5"
            onClick={() => onChange(line.ordered)}
          >
            <Undo2Icon />
            {line.orderedPieces !== null ? 'Use estimated weight' : 'Use ordered amount'}
            <span className="sr-only">of {line.name}</span>
          </Button>
        )}
      </div>
      <QuantityStepper
        id={inputId}
        name={line.name}
        unit={line.unit}
        value={value}
        invalid={!!problem}
        describedBy={problem ? problemId : undefined}
        onChange={onChange}
        onBlur={onBlur}
      />
    </li>
  )
}
