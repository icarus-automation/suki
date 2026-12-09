'use client'

import { useState, useTransition, type FormEvent } from 'react'
import { PlusIcon, Trash2Icon } from 'lucide-react'
import { toast } from 'sonner'
import type { Unit } from '@/generated/prisma/enums'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { parseReplacementQuantity, REPLACEMENT_NOTE_MAX, type ReplacementResult } from '@/lib/packing/packing'
import { unitName } from '@/lib/core/quantity'
import { addReplacement, removeReplacement } from './actions'

export type ReplacementItem = { id: string; name: string; unit: Unit }

/** Adds a free replacement line to an order: an item, how much, and a short note for the suki. */
export function AddReplacementDialog({ orderId, items }: { orderId: string; items: ReplacementItem[] }) {
  const [open, setOpen] = useState(false)

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button type="button" variant="outline" size="sm" />}>
        <PlusIcon />
        Add replacement
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add replacement</DialogTitle>
        </DialogHeader>
        {/* Mounted only while open, so each opening starts empty. */}
        <ReplacementForm orderId={orderId} items={items} onAdded={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  )
}

type FieldName = 'itemId' | 'quantity' | 'note'

function ReplacementForm({
  orderId,
  items,
  onAdded,
}: {
  orderId: string
  items: ReplacementItem[]
  onAdded: () => void
}) {
  const [itemId, setItemId] = useState<string | null>(null)
  const [quantity, setQuantity] = useState('')
  const [note, setNote] = useState('')
  const [errors, setErrors] = useState<Partial<Record<FieldName, string>>>({})
  const [pending, startTransition] = useTransition()
  const item = items.find((option) => option.id === itemId)
  // Nothing to add until something is filled in. Adding closes the dialog.
  const changed = itemId !== null || quantity !== '' || note !== ''

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    // The dialog sits inside the packing page: keep this submit from reaching any form around it.
    event.stopPropagation()

    const found: Partial<Record<FieldName, string>> = {}
    if (!item) found.itemId = 'Choose an item.'
    else {
      const parsed = parseReplacementQuantity(quantity, item.unit)
      if (!parsed.ok) found.quantity = parsed.error
    }
    if (!note.trim()) found.note = 'Say what it replaces, like "For the eggplant".'
    setErrors(found)
    if (Object.keys(found).length > 0 || !item) return

    startTransition(async () => {
      let result: ReplacementResult
      try {
        result = await addReplacement(orderId, { itemId: item.id, quantity, note })
      } catch {
        toast.error('Could not add the replacement. Check your connection and try again.')
        return
      }
      if (result.ok) {
        toast.success('Replacement added')
        onAdded()
        return
      }
      toast.error(result.error)
      // A problem with one field also shows at that field.
      if (result.field) setErrors({ [result.field]: result.error })
    })
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <FieldGroup>
        <Field data-invalid={!!errors.itemId}>
          <FieldLabel htmlFor="replacement-item">Item</FieldLabel>
          <Select
            items={items.map((option) => ({ value: option.id, label: option.name }))}
            value={itemId}
            onValueChange={(value) => {
              setItemId(value)
              setErrors((current) => ({ ...current, itemId: undefined, quantity: undefined }))
            }}
          >
            <SelectTrigger id="replacement-item" className="w-full" aria-invalid={!!errors.itemId}>
              <SelectValue placeholder="Choose an item" />
            </SelectTrigger>
            <SelectContent>
              {items.map((option) => (
                <SelectItem key={option.id} value={option.id}>
                  {option.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FieldError>{errors.itemId}</FieldError>
        </Field>
        <Field data-invalid={!!errors.quantity}>
          <FieldLabel htmlFor="replacement-quantity">
            Quantity{item && <span className="font-normal text-muted-foreground"> ({unitName(item.unit, '2')})</span>}
          </FieldLabel>
          <Input
            id="replacement-quantity"
            value={quantity}
            onChange={(event) => {
              setQuantity(event.target.value)
              setErrors((current) => ({ ...current, quantity: undefined }))
            }}
            inputMode={item?.unit === 'kg' ? 'decimal' : 'numeric'}
            autoComplete="off"
            placeholder={item?.unit === 'kg' ? '0.5' : '1'}
            aria-invalid={!!errors.quantity}
          />
          <FieldError>{errors.quantity}</FieldError>
        </Field>
        <Field data-invalid={!!errors.note}>
          <FieldLabel htmlFor="replacement-note">Note</FieldLabel>
          <Input
            id="replacement-note"
            value={note}
            onChange={(event) => {
              setNote(event.target.value)
              setErrors((current) => ({ ...current, note: undefined }))
            }}
            maxLength={REPLACEMENT_NOTE_MAX}
            autoComplete="off"
            placeholder="For the eggplant"
            aria-invalid={!!errors.note}
            aria-describedby="replacement-note-hint"
          />
          <FieldDescription id="replacement-note-hint">
            Shown on the bill at ₱0.00.
          </FieldDescription>
          <FieldError>{errors.note}</FieldError>
        </Field>
      </FieldGroup>

      <DialogFooter>
        <Button type="submit" disabled={pending || !changed}>
          {pending ? 'Adding…' : 'Add replacement'}
        </Button>
      </DialogFooter>
    </form>
  )
}

/** Removes a replacement line. */
export function RemoveReplacementButton({ id, name }: { id: string; name: string }) {
  const [pending, startTransition] = useTransition()

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          try {
            const result = await removeReplacement(id)
            if (result.ok) toast.success('Replacement removed')
            else toast.error(result.error)
          } catch {
            toast.error('Could not remove this replacement. Try again.')
          }
        })
      }
    >
      <Trash2Icon />
      <span className="sr-only">Remove replacement {name}</span>
    </Button>
  )
}
