'use client'

import { MinusIcon, PlusIcon } from 'lucide-react'
import type { Unit } from '@/generated/prisma/enums'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { parseQuantity, stepQuantity } from '@/lib/core/quantity'

/**
 * A quantity box with − and + buttons that step in the unit's steps (0.25 kg, whole
 * pieces and trays). Used for ordering and for packing.
 */
export function QuantityStepper({
  id,
  name,
  unit,
  value,
  invalid,
  describedBy,
  onChange,
  onBlur,
}: {
  id: string
  /** The item's name, for the buttons' labels. */
  name: string
  unit: Unit
  value: string
  invalid: boolean
  describedBy?: string
  onChange: (value: string) => void
  onBlur?: () => void
}) {
  const parsed = parseQuantity(value, unit)
  const atZero = parsed.ok && parsed.quantity.isZero()

  return (
    <div className="flex shrink-0 items-center overflow-hidden rounded-lg border bg-background has-aria-invalid:border-destructive has-focus-visible:border-ring has-focus-visible:ring-3 has-focus-visible:ring-ring/50">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-11 rounded-none"
        disabled={atZero}
        onClick={() => onChange(stepQuantity(value, unit, -1))}
      >
        <MinusIcon />
        <span className="sr-only">Decrease {name}</span>
      </Button>
      <Input
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
        inputMode={unit === 'kg' ? 'decimal' : 'numeric'}
        autoComplete="off"
        placeholder="0"
        aria-invalid={invalid}
        aria-describedby={describedBy}
        className="h-11 w-14 rounded-none border-0 border-x px-1 text-center text-base tabular-nums focus-visible:border-input focus-visible:ring-0 aria-invalid:ring-0 md:text-base"
      />
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-11 rounded-none"
        onClick={() => onChange(stepQuantity(value, unit, 1))}
      >
        <PlusIcon />
        <span className="sr-only">Increase {name}</span>
      </Button>
    </div>
  )
}
