import type { Metadata } from 'next'
import { Suspense } from 'react'
import { CurrentWeek } from '../week-pages'
import { WeekPageSkeleton } from '../week-page-skeleton'
import { WeekPacking } from './week-packing'

export const metadata: Metadata = { title: 'Packing' }

/** The current week's packing. Other weeks are at /admin/packing/<weekId>. */
export default function PackingPage() {
  return (
    <Suspense fallback={<WeekPageSkeleton />}>
      <CurrentWeek title="Packing" description="Pack each order and mark it packed to bill it.">
        {(weekId) => <WeekPacking weekId={weekId} />}
      </CurrentWeek>
    </Suspense>
  )
}
