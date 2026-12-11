'use client'

import { Fragment, useId, useMemo, useSyncExternalStore } from 'react'
import type { Unit } from '@/generated/prisma/enums'
import { CopyButton } from '@/components/copy-button'
import { ItemThumb } from '@/components/item-thumb'
import { Input } from '@/components/ui/input'
import { formatQuantity } from '@/lib/core/quantity'
import { bufferStorageKey, parseBuffer, readBufferTexts, writeBufferTexts, type BufferTexts } from '@/lib/supplier/buffers'
import { supplierAmountParts, supplierText } from '@/lib/supplier/supplier'

/** One item to buy, as the server worked it out. Amounts are decimal strings. */
export type SupplierItem = {
  itemId: string
  name: string
  unit: Unit
  quantity: string
  replacement: string
  pieces: number
  photoUrl: string | null
}

/** The buffer's unit beside its box: the item's own unit. */
const BUFFER_UNIT: Record<Unit, string> = { kg: 'kg', piece: 'pieces', tray: 'trays' }

// The week's buffers live in localStorage. This small store lets every row read them through
// useSyncExternalStore, so the server render (no buffers) and the browser's never disagree.
// Writes are also kept in memory, so typing still works where storage is blocked.
const listeners = new Set<() => void>()
const written = new Map<string, string | null>()

function subscribe(listener: () => void) {
  // Another tab changed them: read storage again.
  const onStorage = () => {
    written.clear()
    listener()
  }
  listeners.add(listener)
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', onStorage)
  }
}

function readStored(key: string): string | null {
  if (written.has(key)) return written.get(key) ?? null
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

function store(key: string, value: string | null) {
  written.set(key, value)
  try {
    if (value === null) window.localStorage.removeItem(key)
    else window.localStorage.setItem(key, value)
  } catch {
    // Storage is full or blocked: the buffers last until the page is closed.
  }
  for (const listener of listeners) listener()
}

/** The week's buffers as typed, and a way to change one. */
function useBuffers(weekId: string): [BufferTexts, (itemId: string, text: string) => void] {
  const key = bufferStorageKey(weekId)
  const stored = useSyncExternalStore(
    subscribe,
    () => readStored(key),
    () => null,
  )
  const texts = useMemo(() => readBufferTexts(stored), [stored])
  const setText = (itemId: string, text: string) => store(key, writeBufferTexts({ ...texts, [itemId]: text }))
  return [texts, setText]
}

/**
 * The supplier list's items, each with a pahabol buffer to buy extra on top, and the copy
 * button. Totals and the copied text follow the buffers as they are typed.
 */
export function SupplierItems({ weekId, items }: { weekId: string; items: SupplierItem[] }) {
  const [texts, setText] = useBuffers(weekId)

  // Each buffer as an amount; one that cannot be read counts as none until it is fixed.
  const buffers = useMemo(() => {
    const amounts: Record<string, string> = {}
    for (const item of items) {
      const parsed = parseBuffer(texts[item.itemId] ?? '', item.unit)
      if (parsed.ok) amounts[item.itemId] = parsed.quantity.toString()
    }
    return amounts
  }, [items, texts])

  return (
    <section aria-labelledby="supplier-items" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="supplier-items" className="font-heading text-base font-semibold">
          Items <span className="font-normal text-muted-foreground">({items.length})</span>
        </h2>
        <CopyButton text={supplierText(items, buffers)} size="default" copiedMessage="Supplier list copied">
          Copy as text
        </CopyButton>
      </div>
      <ul className="divide-y overflow-hidden rounded-lg border bg-card">
        {items.map((item) => (
          <SupplierRow
            key={item.itemId}
            item={item}
            text={texts[item.itemId] ?? ''}
            buffer={buffers[item.itemId]}
            onChange={(text) => setText(item.itemId, text)}
          />
        ))}
      </ul>
      <p className="px-1 text-muted-foreground">
        These totals follow what was ordered, not what was packed.
        {items.some((item) => item.pieces > 0) &&
          ' Items ordered by the piece are listed in pieces, apart from the kilos, since their weight varies.'}{' '}
        Add a pahabol buffer to buy extra for late orders. Buffers are saved in this browser for this week.
      </p>
    </section>
  )
}

function SupplierRow({
  item,
  text,
  buffer,
  onChange,
}: {
  item: SupplierItem
  text: string
  /** The buffer as an amount, or undefined while what is typed cannot be read. */
  buffer: string | undefined
  onChange: (text: string) => void
}) {
  const errorId = useId()
  const parsed = parseBuffer(text, item.unit)
  const error = parsed.ok ? null : parsed.error
  const hasBuffer = buffer !== undefined && buffer !== '0'

  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
      <ItemThumb name={item.name} photoUrl={item.photoUrl} />
      <div className="min-w-0 flex-1">
        <p className="font-medium break-words">{item.name}</p>
        {item.replacement !== '0' && (
          <p className="text-muted-foreground">Includes {formatQuantity(item.replacement, item.unit)} for replacements</p>
        )}
        {error && (
          <p id={errorId} className="text-destructive">
            {error}
          </p>
        )}
      </div>
      {/* On phones the buffer goes on its own line under the name, and the total stays beside
          the name; from tablet width the buffer sits between them. */}
      <label className="order-last flex w-full items-center gap-2 pl-13 text-muted-foreground sm:order-none sm:w-auto sm:pl-0">
        Pahabol
        <Input
          value={text}
          onChange={(event) => onChange(event.target.value)}
          inputMode={item.unit === 'kg' ? 'decimal' : 'numeric'}
          placeholder="0"
          autoComplete="off"
          aria-label={`Pahabol buffer for ${item.name}, in ${BUFFER_UNIT[item.unit]}`}
          aria-invalid={error !== null}
          aria-describedby={error ? errorId : undefined}
          className="h-8 w-16 text-right text-foreground tabular-nums"
        />
        <span aria-hidden className="w-11">
          {BUFFER_UNIT[item.unit]}
        </span>
      </label>
      <span
        // A long total like "2.5 kg and 5 pcs" wraps at a space on a narrow phone, never off the edge.
        className="max-w-[45%] text-right text-base font-semibold tabular-nums sm:max-w-none sm:min-w-36 sm:whitespace-nowrap"
        // Announced as the buffer changes it.
        aria-live="polite"
      >
        {supplierAmountParts(item, buffer).map((part, i) => (
          <Fragment key={part}>
            {i > 0 && ' and '}
            <span className="whitespace-nowrap">{part}</span>
          </Fragment>
        ))}
        {hasBuffer && <span className="sr-only">, including the pahabol buffer</span>}
      </span>
    </li>
  )
}
