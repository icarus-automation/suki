import type { Metadata } from 'next'
import Link from 'next/link'
import { Suspense } from 'react'
import { ClipboardListIcon } from 'lucide-react'
import { EmptyState } from '@/components/empty-state'
import { PageHeader } from '@/components/page-header'
import { buttonVariants } from '@/components/ui/button'
import { requireOwner } from '@/lib/core/auth'
import { prisma } from '@/lib/core/db'
import { WeekPageSkeleton } from '../week-page-skeleton'
import { WeekOrders } from './week-orders'

export const metadata: Metadata = { title: 'Orders' }

/** The current week's orders. Other weeks are at /admin/orders/<weekId>. */
export default function OrdersPage() {
  return (
    <Suspense fallback={<WeekPageSkeleton />}>
      <CurrentWeekOrders />
    </Suspense>
  )
}

async function CurrentWeekOrders() {
  await requireOwner()
  // The current week is the latest one, as on /prices and on suki order links.
  const week = await prisma.week.findFirst({ orderBy: { cutoffAt: 'desc' }, select: { id: true } })

  if (!week) {
    return (
      <>
        <PageHeader title="Orders" description="Each week’s orders from your suki." />
        <EmptyState
          icon={<ClipboardListIcon />}
          title="No weeks yet"
          description="Create a week and set its prices. Orders for that week show here."
          action={
            <Link href="/admin" className={buttonVariants()}>
              Go to Weeks
            </Link>
          }
        />
      </>
    )
  }
  return <WeekOrders weekId={week.id} />
}
