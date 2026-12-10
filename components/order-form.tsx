'use client'

import { useState, useTransition, type FormEvent } from 'react'
import { InfoIcon } from 'lucide-react'
import { toast } from 'sonner'
import type { Unit } from '@/generated/prisma/enums'
import { ItemThumb } from '@/components/item-thumb'
import { QuantityStepper } from '@/components/quantity-stepper'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { formatPeso, lineTotal } from '@/lib/core/money'
import {
  estimateTotal,
  ORDER_NOTE_MAX,
  parseOrderAmount,
  sameAmount,
  type OrderAmount,
  type OrderInput,
  type SavedOrder,
  type SaveOrderResult,
} from '@/lib/orders/orders'
import { formatQuantity, unitName } from '@/lib/core/quantity'
import { cn } from '@/lib/core/utils'
import { switchAmount } from '@/lib/items/pieces'

/**
 * An item on sale this week, with its price per unit as a decimal string. A kg item with
 * `gramsPerPiece` set can also be ordered by the piece.
 */
export type OrderFormItem = {
  id: string
  name: string
  unit: Unit
  unitPrice: string
  gramsPerPiece: number | null
  photoUrl: string | null
}

/** Shown whenever something is ordered by the piece. */
export const PIECE_ESTIMATE_NOTE =
  'Piece weights and the total are estimates only. The final bill is based on the actual weight in kg on packing day.'

/**
 * A week's order: a quantity stepper for each item on sale, a note, and a bar that
 * stays at the bottom of the screen with the estimated total and Save. Suki use it
 * on their order link and the owner in admin, each with their own `save` action.
 * A kg item with grams per piece set has a kg / pcs toggle: by the piece, the stepper
 * counts whole pieces and the row shows their estimated weight and cost.
 * The form checks quantities as they are typed; the server checks them again. How a
 * save went shows in a toast; a problem with an amount also shows at its item.
 */
export function OrderForm({
  weekId,
  items,
  saved,
  save,
  savedMessage,
  barClassName,
}: {
  weekId: string
  items: OrderFormItem[]
  /** The stored order, or null when there is none yet. */
  saved: SavedOrder | null
  save: (input: OrderInput) => Promise<SaveOrderResult>
  /** The toast once the order is saved, e.g. "Order saved". */
  savedMessage: string
  /** Sets where the bottom bar sits on the page. By default it spans a page with px-4 padding. */
  barClassName?: string
}) {
  const [quantities, setQuantities] = useState<Record<string, string>>(() => saved?.quantities ?? {})
  // Items ordered by the piece. Their quantity is a number of pieces.
  const [byPiece, setByPiece] = useState<ReadonlySet<string>>(() => new Set(saved?.byPiece))
  const [note, setNote] = useState(saved?.note ?? '')
  const [problems, setProblems] = useState<Record<string, string>>({})
  const [pending, startTransition] = useTransition()

  const quantityOf = (item: OrderFormItem) => quantities[item.id] ?? ''
  const amountOf = (item: OrderFormItem) => parseOrderAmount(quantityOf(item), item, byPiece.has(item.id))
  const parsed = items.map((item) => ({ item, parsed: amountOf(item) }))
  const ordered = parsed.flatMap(({ item, parsed }) =>
    parsed.ok && !parsed.amount.quantity.isZero() ? [{ ...parsed.amount, unitPrice: item.unitPrice }] : [],
  )
  const hasPieces = ordered.some((line) => line.orderedPieces !== null)
  // Anything other than zero counts as an entry, including an amount still to be fixed.
  const hasEntries = parsed.some(({ parsed }) => !parsed.ok || !parsed.amount.quantity.isZero())
  // Saving a stored order with nothing in it cancels it; with no stored order there is nothing to save.
  const cancels = saved !== null && !hasEntries
  // What the stored order asks for of an item, as the form reads it: pieces, or a quantity in the unit.
  const savedPieces = new Set(saved?.byPiece)
  const savedAmount = (item: OrderFormItem) => {
    const text = saved?.quantities[item.id] ?? '0'
    return savedPieces.has(item.id) ? { quantity: '0', orderedPieces: Number(text) } : { quantity: text, orderedPieces: null }
  }
  // Whether the form differs from the stored order, compared as the server stores it: amounts by
  // value (blank is 0, 1.50 is 1.5), kg or pieces, and the note trimmed. Once a save refreshes
  // `saved`, it no longer does.
  const changed =
    note.trim() !== (saved?.note ?? '') ||
    parsed.some(({ item, parsed }) => !parsed.ok || !sameAmount(savedAmount(item), parsed.amount))

  /** Switches an item between kilos and pieces, keeping about the same weight. */
  function setPieceMode(item: OrderFormItem, pieces: boolean) {
    if (pieces === byPiece.has(item.id)) return
    setQuantity(item.id, item.gramsPerPiece === null ? '' : switchAmount(quantityOf(item), pieces, item.gramsPerPiece))
    setByPiece((current) => {
      const next = new Set(current)
      if (pieces) next.add(item.id)
      else next.delete(item.id)
      return next
    })
  }

  function setQuantity(itemId: string, value: string) {
    setQuantities((current) => ({ ...current, [itemId]: value }))
    setProblems((current) => {
      const next = { ...current }
      delete next[itemId]
      return next
    })
  }

  function checkQuantity(item: OrderFormItem) {
    const result = amountOf(item)
    if (!result.ok) setProblems((current) => ({ ...current, [item.id]: result.error }))
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const found = Object.fromEntries(
      parsed.flatMap(({ item, parsed }) => (parsed.ok ? [] : [[item.id, parsed.error]])),
    )
    setProblems(found)
    if (Object.keys(found).length > 0) {
      toast.error('Check the highlighted amounts.')
      return
    }

    const input: OrderInput = {
      weekId,
      quantities: Object.fromEntries(items.map((item) => [item.id, quantityOf(item)])),
      byPiece: items.filter((item) => byPiece.has(item.id)).map((item) => item.id),
      note,
    }
    startTransition(async () => {
      try {
        const result = await save(input)
        if (result.ok) {
          toast.success(result.removed ? 'Order cancelled' : savedMessage)
        } else {
          setProblems(result.problems ?? {})
          toast.error(result.error)
        }
      } catch {
        toast.error('Could not save the order. Check your connection and try again.')
      }
    })
  }

  return (
    // In a page that fills the screen, the form stretches so the bar starts at the bottom of the screen.
    <form onSubmit={submit} noValidate className="flex flex-1 flex-col">
      <ul className="divide-y overflow-hidden rounded-lg border bg-card">
        {items.map((item) => (
          <OrderItemRow
            key={item.id}
            item={item}
            value={quantityOf(item)}
            byPiece={byPiece.has(item.id)}
            problem={problems[item.id]}
            onChange={(value) => setQuantity(item.id, value)}
            onBlur={() => checkQuantity(item)}
            onPieceModeChange={(pieces) => setPieceMode(item, pieces)}
          />
        ))}
      </ul>
      <p className="mt-2 px-1 text-muted-foreground">
        Amounts are estimates. The final bill uses what is actually packed.
      </p>

      <div className="mt-6 flex flex-col gap-2">
        <Label htmlFor="order-note">
          Note <span className="font-normal text-muted-foreground">(optional)</span>
        </Label>
        <Textarea
          id="order-note"
          value={note}
          onChange={(event) => setNote(event.target.value)}
          maxLength={ORDER_NOTE_MAX}
          rows={3}
          placeholder="Anything we should know, like how ripe or when to deliver."
          className="bg-card"
        />
      </div>

      <div aria-hidden className="min-h-6 flex-1" />
      <div
        className={cn(
          'sticky bottom-0 z-10 -mx-4 border-t bg-background px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]',
          barClassName,
        )}
      >
        <div className="flex items-center gap-4">
          <div className="min-w-0 flex-1">
            <p className="text-muted-foreground">Estimated total</p>
            <p className="text-xl font-semibold tabular-nums">{formatPeso(estimateTotal(ordered))}</p>
          </div>
          <Button
            type="submit"
            size="lg"
            variant={cancels ? 'destructive' : 'default'}
            disabled={pending || !changed || (saved === null && !hasEntries)}
            className="h-11 px-5 text-base"
          >
            {pending ? 'Saving…' : cancels ? 'Cancel order' : 'Save order'}
          </Button>
        </div>
        {hasPieces && (
          <p className="mt-2 flex items-start gap-2 text-muted-foreground">
            <InfoIcon aria-hidden className="mt-0.5 size-3.5 shrink-0" />
            {PIECE_ESTIMATE_NOTE}
          </p>
        )}
      </div>
    </form>
  )
}

function OrderItemRow({
  item,
  value,
  byPiece,
  problem,
  onChange,
  onBlur,
  onPieceModeChange,
}: {
  item: OrderFormItem
  value: string
  /** Ordered by the piece: `value` is a number of pieces. */
  byPiece: boolean
  problem: string | undefined
  onChange: (value: string) => void
  onBlur: () => void
  onPieceModeChange: (pieces: boolean) => void
}) {
  const inputId = `quantity-${item.id}`
  const problemId = `${inputId}-problem`
  const parsed = parseOrderAmount(value, item, byPiece)
  const amount: OrderAmount | null = parsed.ok && !parsed.amount.quantity.isZero() ? parsed.amount : null
  // Also while ordered by the piece after the owner stopped it, so the suki can switch back to kg.
  const hasToggle = item.unit === 'kg' && (item.gramsPerPiece !== null || byPiece)

  return (
    <li className={cn('flex items-center gap-3 px-4 py-3 transition-colors', amount && 'bg-accent/40')}>
      <ItemThumb name={item.name} photoUrl={item.photoUrl} size="md" />
      <div className="min-w-0 flex-1">
        <label htmlFor={inputId} className="block text-base font-medium break-words">
          {item.name}
          <span className="sr-only">, in {byPiece ? 'pieces' : unitName(item.unit, '2')}</span>
        </label>
        <p className="text-muted-foreground">
          {formatPeso(item.unitPrice)} per {item.unit}
          {amount &&
            (amount.orderedPieces !== null ? (
              <>
                {' · '}
                <span className="whitespace-nowrap">≈ {formatQuantity(amount.quantity, 'kg')}</span>
                {' · '}
                <span className="font-medium whitespace-nowrap text-foreground tabular-nums">
                  est. {formatPeso(lineTotal(amount.quantity, item.unitPrice))}
                </span>
              </>
            ) : (
              <>
                {' · '}
                <span className="font-medium text-foreground tabular-nums">
                  {formatPeso(lineTotal(amount.quantity, item.unitPrice))}
                </span>
              </>
            ))}
        </p>
        {problem && (
          <p id={problemId} className="mt-0.5 text-destructive">
            {problem}
          </p>
        )}
      </div>
      <div className="flex shrink-0 flex-col items-stretch gap-1.5">
        {hasToggle && <PieceToggle name={item.name} byPiece={byPiece} onChange={onPieceModeChange} />}
        <QuantityStepper
          id={inputId}
          name={item.name}
          unit={byPiece ? 'piece' : item.unit}
          value={value}
          invalid={!!problem}
          describedBy={problem ? problemId : undefined}
          onChange={onChange}
          onBlur={onBlur}
        />
      </div>
    </li>
  )
}

/** Whether a kg item is ordered by the kilo or by the piece: two buttons, one pressed. */
function PieceToggle({
  name,
  byPiece,
  onChange,
}: {
  name: string
  byPiece: boolean
  onChange: (pieces: boolean) => void
}) {
  return (
    <div role="group" aria-label={`Order ${name} in`} className="grid grid-cols-2 gap-0.5 rounded-lg bg-muted p-0.5">
      {[false, true].map((pieces) => (
        <Button
          key={String(pieces)}
          type="button"
          variant="ghost"
          size="sm"
          aria-pressed={byPiece === pieces}
          onClick={() => onChange(pieces)}
          className="h-7 rounded-md text-sm text-muted-foreground hover:bg-background/60 aria-pressed:bg-background aria-pressed:text-foreground aria-pressed:shadow-xs"
        >
          {pieces ? 'pcs' : 'kg'}
        </Button>
      ))}
    </div>
  )
}
