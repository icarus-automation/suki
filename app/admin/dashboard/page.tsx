import type { Metadata } from 'next'
import { Suspense } from 'react'
import { PageHeader } from '@/components/page-header'
import { requireOwner } from '@/lib/core/auth'
import { getTrendData } from '@/lib/trends/trend-weeks'
import { parseTrendRange } from '@/lib/trends/trends'
import { DashboardSkeleton, DashboardView } from './dashboard-view'
import { RangeTabs } from './range-tabs'

export const metadata: Metadata = { title: 'Dashboard' }

type Props = PageProps<'/admin/dashboard'>

/** Trends across weeks: sales from the bills, and each item's price and availability. ?range= picks the weeks. */
export default function DashboardPage({ searchParams }: Props) {
  return (
    // While RangeTabs loads another range, the weeks shown stay on screen, dimmed (dashboard-view.tsx).
    <div className="group/dashboard">
      <PageHeader
        title="Dashboard"
        description="Sales, prices and availability across weeks."
        action={
          <Suspense fallback={<RangeTabs value={null} disabled />}>
            <CurrentRange searchParams={searchParams} />
          </Suspense>
        }
      />
      <Suspense fallback={<DashboardSkeleton />}>
        <Dashboard searchParams={searchParams} />
      </Suspense>
    </div>
  )
}

async function CurrentRange({ searchParams }: Pick<Props, 'searchParams'>) {
  return <RangeTabs value={parseTrendRange((await searchParams).range)} />
}

async function Dashboard({ searchParams }: Pick<Props, 'searchParams'>) {
  await requireOwner()
  const range = parseTrendRange((await searchParams).range)
  const { weeks, items } = await getTrendData(range)
  return <DashboardView weeks={weeks} items={items} />
}
