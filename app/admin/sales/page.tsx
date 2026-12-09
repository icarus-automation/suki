import type { Metadata } from 'next'
import { Suspense } from 'react'
import { CurrentWeek } from '../week-pages'
import { WeekPageSkeleton } from '../week-page-skeleton'
import { WeekSales } from './week-sales'

export const metadata: Metadata = { title: 'Sales' }

/** The current week's sales. Other weeks are at /admin/sales/<weekId>. */
export default function SalesPage() {
  return (
    <Suspense fallback={<WeekPageSkeleton />}>
      <CurrentWeek title="Sales" description="Each week’s billed, paid and unpaid totals, and what was sold.">
        {(weekId) => <WeekSales weekId={weekId} />}
      </CurrentWeek>
    </Suspense>
  )
}
