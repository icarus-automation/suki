import type { Metadata } from 'next'
import { Suspense } from 'react'
import { requireOwner } from '@/lib/core/auth'
import { WeekPageSkeleton } from '../../week-page-skeleton'
import { WeekOrders } from '../week-orders'

export const metadata: Metadata = { title: 'Orders' }

export default function WeekOrdersPage({ params }: PageProps<'/admin/orders/[weekId]'>) {
  return (
    <Suspense fallback={<WeekPageSkeleton />}>
      <Orders params={params} />
    </Suspense>
  )
}

async function Orders({ params }: Pick<PageProps<'/admin/orders/[weekId]'>, 'params'>) {
  await requireOwner()
  const { weekId } = await params
  return <WeekOrders weekId={weekId} />
}
