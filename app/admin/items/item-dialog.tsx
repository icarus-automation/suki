'use client'

import { useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { ImagePlusIcon, Trash2Icon } from 'lucide-react'
import { toast } from 'sonner'
import { ItemThumb } from '@/components/item-thumb'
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
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { PHOTO_ACCEPT, PHOTO_HINT, photoProblem } from '@/lib/items/item-photo'
import { saveItem } from '../actions'
import { itemFormData, itemSchema, UNITS, type ItemInput, type ItemRow } from '../schemas'

/** Add an item, or edit `item` when given. */
export function ItemDialog({
  item,
  trigger,
  children,
}: {
  item?: ItemRow
  trigger: ReactElement
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={trigger}>{children}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{item ? 'Edit item' : 'Add item'}</DialogTitle>
        </DialogHeader>
        {/* Mounted only while open, so each opening starts from the saved values. */}
        <ItemForm item={item} onSaved={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  )
}

/** What happens to the item's photo on save. A new photo is previewed from a local URL. */
type PhotoChange = { kind: 'keep' } | { kind: 'remove' } | { kind: 'replace'; file: File; previewUrl: string }

function ItemForm({ item, onSaved }: { item?: ItemRow; onSaved: () => void }) {
  const form = useForm<ItemInput>({
    resolver: zodResolver(itemSchema),
    defaultValues: { name: item?.name ?? '', unit: item?.unit ?? 'kg', active: item?.active ?? true },
  })
  const { isDirty, isSubmitting } = form.formState
  const name = useWatch({ control: form.control, name: 'name' })

  const fileInput = useRef<HTMLInputElement>(null)
  const [photo, setPhoto] = useState<PhotoChange>({ kind: 'keep' })
  const [photoError, setPhotoError] = useState<string | null>(null)
  // Nothing to save until a field or the photo changes. A save closes the dialog.
  const changed = isDirty || photo.kind !== 'keep'
  const shownPhoto =
    photo.kind === 'replace' ? photo.previewUrl : photo.kind === 'keep' ? (item?.photoUrl ?? null) : null

  // Frees a preview once another photo is chosen, or the form closes.
  useEffect(() => {
    if (photo.kind !== 'replace') return
    return () => URL.revokeObjectURL(photo.previewUrl)
  }, [photo])

  function choosePhoto(file: File) {
    const problem = photoProblem(file)
    setPhotoError(problem)
    if (!problem) setPhoto({ kind: 'replace', file, previewUrl: URL.createObjectURL(file) })
  }

  function removePhoto() {
    setPhotoError(null)
    setPhoto(item?.photoUrl ? { kind: 'remove' } : { kind: 'keep' })
  }

  async function onSubmit(input: ItemInput) {
    setPhotoError(null)
    const change = photo.kind === 'replace' ? { replace: photo.file } : photo.kind
    let result
    try {
      result = await saveItem(item?.id ?? null, itemFormData(input, change))
    } catch {
      toast.error('Could not save this item. Check your connection and try again.')
      return
    }
    if (result.ok) {
      toast.success(item ? 'Item saved' : 'Item added')
      onSaved()
      return
    }
    toast.error(result.error)
    // A problem with one field also shows at that field.
    if (result.field === 'photo') setPhotoError(result.error)
    else if (result.field) form.setError(result.field, { message: result.error })
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
      <FieldGroup>
        <Controller
          control={form.control}
          name="name"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="item-name">Name</FieldLabel>
              <Input {...field} id="item-name" autoComplete="off" aria-invalid={fieldState.invalid} />
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />
        <Controller
          control={form.control}
          name="unit"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="item-unit">Sold per</FieldLabel>
              <Select value={field.value} onValueChange={(unit) => unit && field.onChange(unit)}>
                <SelectTrigger id="item-unit" className="w-full" aria-invalid={fieldState.invalid}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {UNITS.map((unit) => (
                    <SelectItem key={unit} value={unit}>
                      {unit}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldError errors={[fieldState.error]} />
            </Field>
          )}
        />
        <Field data-invalid={!!photoError}>
          <FieldLabel htmlFor="item-photo">Photo</FieldLabel>
          <div className="flex items-center gap-4">
            <ItemThumb name={name} photoUrl={shownPhoto} size="lg" />
            <div className="flex flex-col items-start gap-2">
              <div className="flex flex-wrap gap-2">
                <Button
                  id="item-photo"
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-describedby="item-photo-hint"
                  onClick={() => fileInput.current?.click()}
                >
                  <ImagePlusIcon />
                  {shownPhoto ? 'Replace photo' : 'Upload photo'}
                </Button>
                {shownPhoto && (
                  <Button type="button" variant="ghost" size="sm" onClick={removePhoto}>
                    <Trash2Icon />
                    Remove photo
                  </Button>
                )}
              </div>
              <FieldDescription id="item-photo-hint">{PHOTO_HINT}</FieldDescription>
            </div>
          </div>
          <input
            ref={fileInput}
            type="file"
            accept={PHOTO_ACCEPT}
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0]
              // Cleared, so choosing the same file again still counts as a change.
              event.target.value = ''
              if (file) choosePhoto(file)
            }}
          />
          <FieldError>{photoError}</FieldError>
        </Field>
        <Controller
          control={form.control}
          name="active"
          render={({ field }) => (
            <Field orientation="horizontal">
              <FieldContent>
                <FieldLabel htmlFor="item-active">Active</FieldLabel>
                <FieldDescription>Inactive items are left out when you set weekly prices.</FieldDescription>
              </FieldContent>
              <Switch id="item-active" checked={field.value} onCheckedChange={field.onChange} />
            </Field>
          )}
        />
      </FieldGroup>

      <DialogFooter>
        <Button type="submit" disabled={isSubmitting || !changed}>
          {isSubmitting ? 'Saving…' : 'Save'}
        </Button>
      </DialogFooter>
    </form>
  )
}
