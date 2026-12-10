import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { ExternalLinkIcon, MessageSquareTextIcon, RotateCcwIcon } from 'lucide-react'
import { BillLines, PaidStatus } from '@/components/bill-lines'
import { CopyButton } from '@/components/copy-button'
import { ItemThumb } from '@/components/item-thumb'
import { PageHeader } from '@/components/page-header'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { requireOwner } from '@/lib/core/auth'
import { prisma } from '@/lib/core/db'
import { formatPeso } from '@/lib/core/money'
import { formatQuantity } from '@/lib/core/quantity'
import { photoUrl } from '@/lib/core/r2'
import { formatManila, formatWeekRange } from '@/lib/core/time'
import { billFor, orderForBill, weekPrices } from '@/lib/bills/week-bills'
import { ActionButton } from '../../../action-button'
import { reopenOrder } from '../../actions'
import { PackingForm } from '../../packing-form'
import { AddReplacementDialog, RemoveReplacementButton } from '../../replacement-controls'

export const metadata: Metadata = { title: 'Pack order' }

type Props = PageProps<'/admin/packing/[weekId]/[sukiId]'>

/** Packing one suki's order for a week, and its bill once packed. */
export default function PackOrderPage({ params }: Props) {
  return (
    <Suspense fallback={<PackOrderSkeleton />}>
      <PackOrder params={params} />
    </Suspense>
  )
}

async function PackOrder({ params }: Pick<Props, 'params'>) {
  await requireOwner()
  const { weekId, sukiId } = await params

  const [order, week, prices] = await Promise.all([
    prisma.order.findUnique({ where: { weekId_sukiId: { weekId, sukiId } }, select: orderForBill }),
    prisma.week.findUnique({ where: { id: weekId }, select: { id: true, cutoffAt: true } }),
    weekPrices(weekId),
  ])
  if (!order || !week) notFound()

  const amounts = billFor(order, prices)
  const { packedAt, bill } = order

  const header = (
    <PageHeader
      back={{ href: `/admin/packing/${week.id}`, label: 'Packing' }}
      title={order.suki.name}
      badge={
        <>
          {packedAt ? <Badge variant="soft">Packed</Badge> : <Badge variant="outline">To pack</Badge>}
          {order.pahabol && <Badge>Pahabol</Badge>}
        </>
      }
      description={`Week of ${formatWeekRange(week.cutoffAt)}.`}
    />
  )

  const note = order.note && (
    <div className="mb-4 flex items-start gap-3 rounded-lg border bg-card px-4 py-3">
      <MessageSquareTextIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      <p className="min-w-0 break-words whitespace-pre-line">
        <span className="sr-only">Suki’s note: </span>
        {order.note}
      </p>
    </div>
  )

  if (packedAt && bill) {
    return (
      <>
        {header}
        {note}
        <div className="space-y-6">
          <section aria-label="Bill" className="rounded-lg border bg-card">
            <div className="flex flex-col gap-3 border-b px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="flex flex-wrap items-center gap-2 font-medium">
                  Bill {formatPeso(amounts.total)} <PaidStatus paidAt={bill.paidAt} />
                </p>
                <p className="text-muted-foreground">Packed {formatManila(packedAt)}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <CopyButton path={`/b/${bill.token}`} copiedMessage="Bill link copied">
                  Copy bill link
                </CopyButton>
                <a
                  href={`/b/${bill.token}`}
                  target="_blank"
                  rel="noreferrer"
                  className={buttonVariants({ variant: 'outline', size: 'sm' })}
                >
                  <ExternalLinkIcon />
                  Open bill
                  <span className="sr-only">(opens in a new tab)</span>
                </a>
              </div>
            </div>
            <BillLines amounts={amounts} className="px-4" />
          </section>
          <div className="flex flex-col items-start gap-2">
            <ActionButton
              action={reopenOrder.bind(null, order.id)}
              pendingLabel="Reopening…"
              successMessage="Order reopened"
              disabled={bill.paidAt !== null}
            >
              <RotateCcwIcon />
              Reopen to change
            </ActionButton>
            <p className="text-muted-foreground">
              {bill.paidAt
                ? 'This bill is marked paid. Mark it unpaid on the Bills page to reopen the order.'
                : 'Reopening lets you change amounts and replacements. The bill link keeps working and shows the new amounts once you mark it packed again.'}
            </p>
          </div>
        </div>
      </>
    )
  }

  // Replacements can be any item still sold, on sale this week or not: they are free.
  const items = await prisma.item.findMany({
    where: { active: true },
    orderBy: { name: 'asc' },
    select: { id: true, name: true, unit: true },
  })

  return (
    <>
      {header}
      {note}
      <PackingForm
        orderId={order.id}
        lines={order.lines.map(({ quantity, orderedPieces, packedQuantity, item }) => ({
          itemId: item.id,
          name: item.name,
          unit: item.unit,
          ordered: quantity.toString(),
          orderedPieces,
          packed: (packedQuantity ?? quantity).toString(),
          unitPrice: prices.get(item.id)?.toFixed(2) ?? null,
          photoUrl: photoUrl(item.photoKey),
        }))}
      >
        <section aria-labelledby="replacements" className="mt-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="replacements" className="font-heading text-base font-semibold">
              Replacements <span className="font-normal text-muted-foreground">({order.replacements.length})</span>
            </h2>
            <AddReplacementDialog orderId={order.id} items={items} />
          </div>
          {order.replacements.length === 0 ? (
            <p className="rounded-lg border border-dashed bg-card px-4 py-6 text-center text-muted-foreground">
              Something not available? Add a free replacement. It shows on the bill at ₱0.00 with your note.
            </p>
          ) : (
            <ul className="divide-y overflow-hidden rounded-lg border bg-card">
              {order.replacements.map((replacement) => (
                <li key={replacement.id} className="flex items-center gap-3 px-4 py-3">
                  <ItemThumb name={replacement.item.name} photoUrl={photoUrl(replacement.item.photoKey)} />
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 font-medium break-words">
                      {replacement.item.name}
                      <Badge variant="soft">Replacement</Badge>
                    </p>
                    <p className="text-muted-foreground break-words">
                      {formatQuantity(replacement.quantity, replacement.item.unit)} · {replacement.note} · {formatPeso('0')}
                    </p>
                  </div>
                  <RemoveReplacementButton id={replacement.id} name={replacement.item.name} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </PackingForm>
    </>
  )
}

function PackOrderSkeleton() {
  return (
    <div>
      <Skeleton className="mb-3 h-5 w-20" />
      <Skeleton className="h-8 w-56" />
      <Skeleton className="mt-2 mb-6 h-4 w-48" />
      <Skeleton className="h-80 w-full rounded-lg" />
    </div>
  )
}
