import type { Metadata } from 'next'
import { Suspense } from 'react'
import { requireOwner } from '@/lib/core/auth'
import { WeekPageSkeleton } from '../../week-page-skeleton'
import { SupplierList } from '../supplier-list'

export const metadata: Metadata = { title: 'Supplier list' }

type Props = PageProps<'/admin/supplier/[weekId]'>

export default function WeekSupplierPage({ params }: Props) {
  return (
    <Suspense fallback={<WeekPageSkeleton />}>
      <WeekSupplier params={params} />
    </Suspense>
  )
}

async function WeekSupplier({ params }: Pick<Props, 'params'>) {
  await requireOwner()
  const { weekId } = await params
  return <SupplierList weekId={weekId} />
}
