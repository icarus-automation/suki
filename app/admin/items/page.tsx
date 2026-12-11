import type { Metadata } from 'next'
import { Suspense } from 'react'
import { CarrotIcon } from 'lucide-react'
import { EmptyState } from '@/components/empty-state'
import { PageHeader } from '@/components/page-header'
import { Skeleton } from '@/components/ui/skeleton'
import { requireOwner } from '@/lib/core/auth'
import { prisma } from '@/lib/core/db'
import { photoUrl } from '@/lib/core/r2'
import { FilterTabs } from '../filter-tabs'
import { AddItemButton } from './add-item-button'
import { ItemsTable } from './items-table'

export const metadata: Metadata = { title: 'Items' }

export default function ItemsPage({ searchParams }: PageProps<'/admin/items'>) {
  return (
    <>
      <PageHeader
        title="Items"
        description="Everything you sell. Set each week’s prices from that week’s page."
        action={<AddItemButton />}
      />
      <Suspense fallback={<Skeleton className="h-64 w-full rounded-lg" />}>
        <Items searchParams={searchParams} />
      </Suspense>
    </>
  )
}

/** Active items by default; inactive ones at /admin/items?show=inactive. */
async function Items({ searchParams }: Pick<PageProps<'/admin/items'>, 'searchParams'>) {
  await requireOwner()
  const inactive = (await searchParams).show === 'inactive'
  const [items, activeCount, inactiveCount] = await Promise.all([
    prisma.item.findMany({
      where: { active: !inactive },
      orderBy: { name: 'asc' },
      select: { id: true, name: true, unit: true, active: true, gramsPerPiece: true, photoKey: true },
    }),
    prisma.item.count({ where: { active: true } }),
    prisma.item.count({ where: { active: false } }),
  ])

  if (activeCount + inactiveCount === 0) {
    return (
      <EmptyState
        icon={<CarrotIcon />}
        title="No items yet"
        description="Add the first item you sell. You set its price each week."
        action={<AddItemButton />}
      />
    )
  }

  return (
    <>
      <FilterTabs
        label="Active or inactive"
        tabs={[
          { label: 'Active', href: '/admin/items', count: activeCount, current: !inactive },
          { label: 'Inactive', href: '/admin/items?show=inactive', count: inactiveCount, current: inactive },
        ]}
      />

      {items.length === 0 ? (
        inactive ? (
          <p className="rounded-lg border border-dashed bg-card px-4 py-6 text-center text-muted-foreground">
            No inactive items. Turning an item off leaves it out when you set weekly prices.
          </p>
        ) : (
          <EmptyState
            icon={<CarrotIcon />}
            title="No active items"
            description="Add an item, or turn one back on from Inactive."
            action={<AddItemButton />}
          />
        )
      ) : (
        <ItemsTable items={items.map(({ photoKey, ...item }) => ({ ...item, photoUrl: photoUrl(photoKey) }))} />
      )}
    </>
  )
}
