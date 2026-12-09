import Link from 'next/link'
import { notFound } from 'next/navigation'
import { CircleCheckIcon, ExternalLinkIcon, ReceiptTextIcon, Undo2Icon } from 'lucide-react'
import { PaidStatus } from '@/components/bill-lines'
import { CopyButton } from '@/components/copy-button'
import { EmptyState } from '@/components/empty-state'
import { buttonVariants } from '@/components/ui/button'
import { formatPeso } from '@/lib/core/money'
import { getWeekBills } from '@/lib/bills/week-bills'
import { ActionButton } from '../action-button'
import { WeekHeader } from '../week-pages'
import { markBillPaid, markBillUnpaid } from './actions'

/**
 * Every bill of one week, one per packed order: its total, paid or unpaid, its link to
 * send the suki, and the paid mark. The caller has already checked for the owner.
 */
export async function WeekBills({ weekId }: { weekId: string }) {
  const data = await getWeekBills(weekId)
  if (!data) notFound()
  const { week, bills, toPack } = data

  const header = <WeekHeader title="Bills" week={week} basePath="/admin/bills" />
  const toPackNotice = toPack > 0 && (
    <p className="mb-4 rounded-lg bg-accent px-4 py-3 text-accent-foreground">
      {toPack} {toPack === 1 ? 'order is' : 'orders are'} still to pack. Each gets a bill once you mark it packed.{' '}
      <Link href={`/admin/packing/${week.id}`} className="font-medium underline underline-offset-4">
        Go to Packing
      </Link>
    </p>
  )

  if (bills.length === 0) {
    return (
      <>
        {header}
        <EmptyState
          icon={<ReceiptTextIcon />}
          title="No bills yet"
          description="Mark an order packed to give it a bill and a link for your suki."
          action={
            <Link href={`/admin/packing/${week.id}`} className={buttonVariants()}>
              Go to Packing
            </Link>
          }
        />
      </>
    )
  }

  return (
    <>
      {header}
      {toPackNotice}
      <ul className="divide-y overflow-hidden rounded-lg border bg-card">
        {bills.map(({ order, bill, amounts }) => (
          <li key={bill.id} className="flex flex-col gap-3 px-4 py-3 md:flex-row md:items-center md:gap-4">
            <div className="min-w-0 flex-1">
              <p className="font-medium break-words">
                <Link
                  href={`/admin/packing/${week.id}/${order.suki.id}`}
                  className="underline-offset-4 hover:underline"
                >
                  {order.suki.name}
                </Link>
              </p>
              <p className="mt-1">
                <PaidStatus paidAt={bill.paidAt} />
              </p>
            </div>
            <p className="text-base font-semibold tabular-nums md:w-28 md:text-right">
              <span className="sr-only">Total </span>
              {formatPeso(amounts.total)}
            </p>
            <div className="flex flex-wrap items-start gap-2">
              <CopyButton path={`/b/${bill.token}`} copiedMessage="Bill link copied">
                Copy link
              </CopyButton>
              <a
                href={`/b/${bill.token}`}
                target="_blank"
                rel="noreferrer"
                className={buttonVariants({ variant: 'outline', size: 'sm' })}
              >
                <ExternalLinkIcon />
                Open
                <span className="sr-only">{order.suki.name}’s bill (opens in a new tab)</span>
              </a>
              {bill.paidAt ? (
                <ActionButton
                  action={markBillUnpaid.bind(null, bill.id)}
                  pendingLabel="Saving…"
                  successMessage="Marked unpaid"
                  variant="ghost"
                >
                  <Undo2Icon />
                  Mark unpaid
                </ActionButton>
              ) : (
                <ActionButton
                  action={markBillPaid.bind(null, bill.id)}
                  pendingLabel="Saving…"
                  successMessage="Marked paid"
                  variant="default"
                >
                  <CircleCheckIcon />
                  Mark paid
                </ActionButton>
              )}
            </div>
          </li>
        ))}
      </ul>
    </>
  )
}
