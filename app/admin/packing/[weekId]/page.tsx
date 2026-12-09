import type { Metadata } from 'next'
import { Suspense } from 'react'
import { requireOwner } from '@/lib/core/auth'
import { WeekPageSkeleton } from '../../week-page-skeleton'
import { WeekPacking } from '../week-packing'

export const metadata: Metadata = { title: 'Packing' }

type Props = PageProps<'/admin/packing/[weekId]'>

export default function WeekPackingPage({ params }: Props) {
  return (
    <Suspense fallback={<WeekPageSkeleton />}>
      <Packing params={params} />
    </Suspense>
  )
}

async function Packing({ params }: Pick<Props, 'params'>) {
  await requireOwner()
  const { weekId } = await params
  return <WeekPacking weekId={weekId} />
}
