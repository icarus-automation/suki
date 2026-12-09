import type { Metadata } from 'next'
import { Suspense } from 'react'
import { requireOwner } from '@/lib/core/auth'
import { WeekPageSkeleton } from '../../week-page-skeleton'
import { WeekBills } from '../week-bills'

export const metadata: Metadata = { title: 'Bills' }

type Props = PageProps<'/admin/bills/[weekId]'>

export default function WeekBillsPage({ params }: Props) {
  return (
    <Suspense fallback={<WeekPageSkeleton />}>
      <Bills params={params} />
    </Suspense>
  )
}

async function Bills({ params }: Pick<Props, 'params'>) {
  await requireOwner()
  const { weekId } = await params
  return <WeekBills weekId={weekId} />
}
