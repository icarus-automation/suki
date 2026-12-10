'use client'

import { useMemo, type ComponentProps } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { toast } from 'sonner'
import { ItemThumb } from '@/components/item-thumb'
import { PageHeader } from '@/components/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Field, FieldContent, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { saveWeekPrices } from '../../actions'
import { weekPricesSchema, type ItemRow, type WeekPricesInput } from '../../schemas'

type PricedItem = Omit<ItemRow, 'gramsPerPiece'> & { price: string }

/** The week's prices, with its page header: saving them is the page's main action. */
export function WeekPriceForm({
  header,
  weekId,
  items,
}: {
  header: Omit<ComponentProps<typeof PageHeader>, 'action'>
  weekId: string
  items: PricedItem[]
}) {
  // Keyed by item id, and kept in sync with the server: after a save the page
  // refreshes and the form resets to the stored prices.
  const values = useMemo<WeekPricesInput>(
    () => ({ weekId, prices: Object.fromEntries(items.map((item) => [item.id, item.price])) }),
    [weekId, items],
  )
  const form = useForm<WeekPricesInput>({ resolver: zodResolver(weekPricesSchema), values })
  const { errors, isDirty, isSubmitting } = form.formState

  async function onSubmit(input: WeekPricesInput) {
    try {
      const result = await saveWeekPrices(input)
      if (result.ok) {
        toast.success('Prices saved')
        // What was saved is the form's new starting point, so Save turns off again. The refresh
        // alone does not do it when the stored prices are unchanged, as for 80.5 over 80.50.
        form.reset(input)
      } else {
        toast.error(result.error)
      }
    } catch {
      toast.error('Could not save the prices. Check your connection and try again.')
    }
  }

  // Nothing to save until a price changes.
  const saveButton = (
    <Button type="submit" disabled={isSubmitting || !isDirty}>
      {isSubmitting ? 'Saving…' : 'Save prices'}
    </Button>
  )

  return (
    // The list can be long, so Save is both in the header and at the end of the list.
    <form onSubmit={form.handleSubmit(onSubmit)}>
      <PageHeader
        {...header}
        action={saveButton}
      />
      <div className="overflow-hidden rounded-lg border bg-card">
        <div className="divide-y">
          {items.map((item) => {
            const error = errors.prices?.[item.id]
            return (
              <Field
                key={item.id}
                orientation="horizontal"
                data-invalid={!!error}
                className="gap-3 px-4 py-3 has-[>[data-slot=field-content]]:items-center sm:gap-4"
              >
                <ItemThumb name={item.name} photoUrl={item.photoUrl} className="max-sm:hidden" />
                <FieldContent>
                  <FieldLabel htmlFor={`price-${item.id}`} className="font-medium">
                    {item.name}
                    {!item.active && <Badge variant="outline">Inactive</Badge>}
                  </FieldLabel>
                  <FieldError errors={[error]} />
                </FieldContent>
                <div className="flex items-center gap-2">
                  <span className="text-muted-foreground">₱</span>
                  <Input
                    id={`price-${item.id}`}
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder="Not on sale"
                    aria-invalid={!!error}
                    className="w-24 text-right tabular-nums sm:w-32"
                    {...form.register(`prices.${item.id}`)}
                  />
                  <span className="w-12 text-muted-foreground sm:w-14">/ {item.unit}</span>
                </div>
              </Field>
            )
          })}
        </div>
        <div className="flex flex-col gap-3 border-t bg-muted/50 px-4 py-3 sm:flex-row sm:items-center sm:justify-end">
          {saveButton}
        </div>
      </div>
    </form>
  )
}
