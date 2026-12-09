'use client'

import { useState, useTransition, type FormEvent } from 'react'
import { toast } from 'sonner'
import type { Unit } from '@/generated/prisma/enums'
import { ItemThumb } from '@/components/item-thumb'
import { QuantityStepper } from '@/components/quantity-stepper'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { formatPeso, lineTotal } from '@/lib/core/money'
import { estimateTotal, ORDER_NOTE_MAX, type OrderInput, type SaveOrderResult } from '@/lib/orders/orders'
import { parseQuantity, unitName } from '@/lib/core/quantity'
import { cn } from '@/lib/core/utils'

/** An item on sale this week, with its price per unit as a decimal string. */
export type OrderFormItem = { id: string; name: string; unit: Unit; unitPrice: string; photoUrl: string | null }

/** An order as stored: the quantity of each ordered item by item id, and the note. */
export type SavedOrder = { quantities: Record<string, string>; note: string }

/**
 * A week's order: a quantity stepper for each item on sale, a note, and a bar that
 * stays at the bottom of the screen with the estimated total and Save. Suki use it
 * on their order link and the owner in admin, each with their own `save` action.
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
  const [note, setNote] = useState(saved?.note ?? '')
  const [problems, setProblems] = useState<Record<string, string>>({})
  const [pending, startTransition] = useTransition()

  const quantityOf = (item: OrderFormItem) => quantities[item.id] ?? ''
  const parsed = items.map((item) => ({ item, parsed: parseQuantity(quantityOf(item), item.unit) }))
  const ordered = parsed.flatMap(({ item, parsed }) =>
    parsed.ok && !parsed.quantity.isZero() ? [{ quantity: parsed.quantity, unitPrice: item.unitPrice }] : [],
  )
  // Anything other than zero counts as an entry, including an amount still to be fixed.
  const hasEntries = parsed.some(({ parsed }) => !parsed.ok || !parsed.quantity.isZero())
  // Saving a stored order with nothing in it cancels it; with no stored order there is nothing to save.
  const cancels = saved !== null && !hasEntries
  // Whether the form differs from the stored order, compared as the server stores it: amounts by
  // value (blank is 0, 1.50 is 1.5) and the note trimmed. Once a save refreshes `saved`, it no longer does.
  const changed =
    note.trim() !== (saved?.note ?? '') ||
    parsed.some(({ item, parsed }) => !parsed.ok || !parsed.quantity.equals(saved?.quantities[item.id] ?? '0'))

  function setQuantity(itemId: string, value: string) {
    setQuantities((current) => ({ ...current, [itemId]: value }))
    setProblems((current) => {
      const next = { ...current }
      delete next[itemId]
      return next
    })
  }

  function checkQuantity(item: OrderFormItem) {
    const result = parseQuantity(quantityOf(item), item.unit)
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
            problem={problems[item.id]}
            onChange={(value) => setQuantity(item.id, value)}
            onBlur={() => checkQuantity(item)}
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
      </div>
    </form>
  )
}

function OrderItemRow({
  item,
  value,
  problem,
  onChange,
  onBlur,
}: {
  item: OrderFormItem
  value: string
  problem: string | undefined
  onChange: (value: string) => void
  onBlur: () => void
}) {
  const inputId = `quantity-${item.id}`
  const problemId = `${inputId}-problem`
  const parsed = parseQuantity(value, item.unit)
  const amount = parsed.ok && !parsed.quantity.isZero() ? parsed.quantity : null

  return (
    <li className={cn('flex items-center gap-3 px-4 py-3 transition-colors', amount && 'bg-accent/40')}>
      <ItemThumb name={item.name} photoUrl={item.photoUrl} size="md" />
      <div className="min-w-0 flex-1">
        <label htmlFor={inputId} className="block text-base font-medium break-words">
          {item.name}
          <span className="sr-only">, in {unitName(item.unit, '2')}</span>
        </label>
        <p className="text-muted-foreground">
          {formatPeso(item.unitPrice)} per {item.unit}
          {amount && (
            <>
              {' · '}
              <span className="font-medium text-foreground tabular-nums">
                {formatPeso(lineTotal(amount, item.unitPrice))}
              </span>
            </>
          )}
        </p>
        {problem && (
          <p id={problemId} className="mt-0.5 text-destructive">
            {problem}
          </p>
        )}
      </div>
      <QuantityStepper
        id={inputId}
        name={item.name}
        unit={item.unit}
        value={value}
        invalid={!!problem}
        describedBy={problem ? problemId : undefined}
        onChange={onChange}
        onBlur={onBlur}
      />
    </li>
  )
}
