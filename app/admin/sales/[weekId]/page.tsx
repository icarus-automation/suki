import type { Metadata } from 'next'
import { Suspense } from 'react'
import { requireOwner } from '@/lib/core/auth'
import { WeekPageSkeleton } from '../../week-page-skeleton'
import { WeekSales } from '../week-sales'

export const metadata: Metadata = { title: 'Sales' }

type Props = PageProps<'/admin/sales/[weekId]'>

export default function WeekSalesPage({ params }: Props) {
  return (
    <Suspense fallback={<WeekPageSkeleton />}>
      <Sales params={params} />
    </Suspense>
  )
}

async function Sales({ params }: Pick<Props, 'params'>) {
  await requireOwner()
  const { weekId } = await params
  return <WeekSales weekId={weekId} />
}
