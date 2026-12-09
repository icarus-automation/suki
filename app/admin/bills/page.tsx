import type { Metadata } from 'next'
import { Suspense } from 'react'
import { CurrentWeek } from '../week-pages'
import { WeekPageSkeleton } from '../week-page-skeleton'
import { WeekBills } from './week-bills'

export const metadata: Metadata = { title: 'Bills' }

/** The current week's bills. Other weeks are at /admin/bills/<weekId>. */
export default function BillsPage() {
  return (
    <Suspense fallback={<WeekPageSkeleton />}>
      <CurrentWeek title="Bills" description="Each packed order’s bill, its link, and whether it is paid.">
        {(weekId) => <WeekBills weekId={weekId} />}
      </CurrentWeek>
    </Suspense>
  )
}
