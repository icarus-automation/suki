import type { Metadata } from 'next'
import { Suspense } from 'react'
import { CurrentWeek } from '../week-pages'
import { WeekPageSkeleton } from '../week-page-skeleton'
import { SupplierList } from './supplier-list'

export const metadata: Metadata = { title: 'Supplier list' }

/** The current week's supplier list. Other weeks are at /admin/supplier/<weekId>. */
export default function SupplierPage() {
  return (
    <Suspense fallback={<WeekPageSkeleton />}>
      <CurrentWeek title="Supplier list" description="How much of each item to buy for the week’s orders.">
        {(weekId) => <SupplierList weekId={weekId} />}
      </CurrentWeek>
    </Suspense>
  )
}
