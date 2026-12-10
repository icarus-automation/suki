import type { Metadata } from 'next'
import { Suspense } from 'react'
import { PageHeader } from '@/components/page-header'
import { Skeleton } from '@/components/ui/skeleton'
import { requireOwner } from '@/lib/core/auth'
import { prisma } from '@/lib/core/db'
import { photoUrl } from '@/lib/core/r2'
import { AddItemButton } from './add-item-button'
import { ItemsTable } from './items-table'

export const metadata: Metadata = { title: 'Items' }

export default function ItemsPage() {
  return (
    <>
      <PageHeader
        title="Items"
        description="Everything you sell. Set each week’s prices from that week’s page."
        action={<AddItemButton />}
      />
      <Suspense fallback={<Skeleton className="h-64 w-full rounded-lg" />}>
        <Items />
      </Suspense>
    </>
  )
}

async function Items() {
  await requireOwner()
  const items = await prisma.item.findMany({
    orderBy: [{ active: 'desc' }, { name: 'asc' }],
    select: { id: true, name: true, unit: true, active: true, gramsPerPiece: true, photoKey: true },
  })
  return (
    <ItemsTable items={items.map(({ photoKey, ...item }) => ({ ...item, photoUrl: photoUrl(photoKey) }))} />
  )
}
