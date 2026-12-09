'use client'

import { useState, useTransition, type ReactElement, type ReactNode } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { RefreshCwIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldSeparator,
} from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { newSukiLink, saveSuki } from '../actions'
import { SUKI_NOTE_MAX, sukiSchema, type SukiInput, type SukiRow } from '../schemas'
import { CopyLinkButton, useOrderLink } from './copy-link-button'

/** Add a suki, or edit `suki` when given: their name, note and order link. */
export function SukiDialog({
  suki,
  trigger,
  children,
}: {
  suki?: SukiRow
  trigger: ReactElement
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={trigger}>{children}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{suki ? 'Edit suki' : 'Add suki'}</DialogTitle>
        </DialogHeader>
        {/* Mounted only while open, so each opening starts from the saved values. */}
        <SukiForm suki={suki} onSaved={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  )
}

function SukiForm({ suki, onSaved }: { suki?: SukiRow; onSaved: () => void }) {
  const form = useForm<SukiInput>({
    resolver: zodResolver(sukiSchema),
    defaultValues: { name: suki?.name ?? '', note: suki?.note ?? '' },
  })
  const { isDirty, isSubmitting } = form.formState

  async function onSubmit(input: SukiInput) {
    let result
    try {
      result = await saveSuki(suki?.id ?? null, input)
    } catch {
      toast.error('Could not save this suki. Check your connection and try again.')
      return
    }
    if (result.ok) {
      toast.success(suki ? 'Suki saved' : 'Suki added')
      onSaved()
    } else {
      toast.error(result.error)
    }
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
      <FieldGroup>
        <Controller
          control={form.control}
          name="name"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="suki-name">Name</FieldLabel>
              <Input {...field} id="suki-name" autoComplete="off" aria-invalid={fieldState.invalid} />
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />
        <Controller
          control={form.control}
          name="note"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="suki-note">Note</FieldLabel>
              <Textarea
                {...field}
                id="suki-note"
                rows={3}
                maxLength={SUKI_NOTE_MAX}
                placeholder="Address, landmarks, delivery details"
                aria-invalid={fieldState.invalid}
                aria-describedby="suki-note-hint"
              />
              <FieldDescription id="suki-note-hint">Optional. Only you see this.</FieldDescription>
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />
        {suki ? (
          <>
            <FieldSeparator />
            <OrderLinkField suki={suki} />
          </>
        ) : (
          <FieldDescription>Copy their order link after you save.</FieldDescription>
        )}
      </FieldGroup>

      <DialogFooter>
        {/* Nothing to save until something changes. A save closes the dialog. */}
        <Button type="submit" disabled={isSubmitting || !isDirty}>
          {isSubmitting ? 'Saving…' : 'Save'}
        </Button>
      </DialogFooter>
    </form>
  )
}

/** The suki's order link, to copy, and a way to replace it if it got into the wrong hands. */
function OrderLinkField({ suki }: { suki: SukiRow }) {
  const link = useOrderLink(suki.token)
  const [confirming, setConfirming] = useState(false)
  const [pending, startTransition] = useTransition()

  function makeNewLink() {
    startTransition(async () => {
      try {
        const result = await newSukiLink(suki.id)
        if (result.ok) {
          setConfirming(false)
          toast.success('New link made', {
            description: `The old link no longer works. Send ${suki.name} this one.`,
          })
        } else {
          toast.error(result.error)
        }
      } catch {
        toast.error('Could not make a new link. Check your connection and try again.')
      }
    })
  }

  return (
    <Field>
      <FieldLabel htmlFor="suki-link">Order link</FieldLabel>
      <div className="flex gap-2">
        <Input
          id="suki-link"
          readOnly
          value={link}
          onFocus={(event) => event.target.select()}
          aria-describedby="suki-link-hint"
          className="min-w-0 flex-1 text-muted-foreground"
        />
        <CopyLinkButton token={suki.token} size="default" />
      </div>
      <FieldDescription id="suki-link-hint">
        {suki.active
          ? 'Always opens the current week’s order. No sign-in needed.'
          : `This link is archived. It shows as no longer active. Reactivate ${suki.name} to turn it back on.`}
      </FieldDescription>
      {confirming ? (
        <div role="group" aria-label="Make a new link" className="rounded-lg border bg-muted/50 p-3">
          <p>Make a new link? The current link stops working right away.</p>
          <div className="mt-3 flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setConfirming(false)}>
              Keep current link
            </Button>
            <Button type="button" variant="destructive" size="sm" disabled={pending} onClick={makeNewLink}>
              {pending ? 'Making link…' : 'Make new link'}
            </Button>
          </div>
        </div>
      ) : (
        <div>
          <Button type="button" variant="ghost" size="sm" className="-ml-2.5" onClick={() => setConfirming(true)}>
            <RefreshCwIcon />
            Make a new link
          </Button>
        </div>
      )}
    </Field>
  )
}
