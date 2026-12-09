import type { Metadata } from 'next'
import Link from 'next/link'
import { Suspense } from 'react'
import { ArchiveIcon, ArchiveRestoreIcon, PencilIcon, PlusIcon, UsersIcon } from 'lucide-react'
import { EmptyState } from '@/components/empty-state'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { requireOwner } from '@/lib/core/auth'
import { prisma } from '@/lib/core/db'
import { cn } from '@/lib/core/utils'
import { ActionButton } from '../action-button'
import { archiveSuki, reactivateSuki } from '../actions'
import { CopyLinkButton } from './copy-link-button'
import { SukiDialog } from './suki-dialog'

export const metadata: Metadata = { title: 'Suki' }

export default function SukiPage({ searchParams }: PageProps<'/admin/suki'>) {
  return (
    <>
      <PageHeader
        title="Suki"
        description="Your regular customers. Each has a personal link that opens the current week’s order."
        action={<AddSukiButton />}
      />
      <Suspense fallback={<Skeleton className="h-64 w-full rounded-lg" />}>
        <SukiList searchParams={searchParams} />
      </Suspense>
    </>
  )
}

/** The page's main action: in its header, and in the empty list. */
function AddSukiButton() {
  return (
    <SukiDialog trigger={<Button />}>
      <PlusIcon />
      Add suki
    </SukiDialog>
  )
}

/** Active suki by default; archived ones at /admin/suki?show=archived. */
async function SukiList({ searchParams }: Pick<PageProps<'/admin/suki'>, 'searchParams'>) {
  await requireOwner()
  const archived = (await searchParams).show === 'archived'
  const [suki, activeCount, archivedCount] = await Promise.all([
    prisma.suki.findMany({
      where: { active: !archived },
      orderBy: { name: 'asc' },
      select: { id: true, name: true, note: true, token: true, active: true },
    }),
    prisma.suki.count({ where: { active: true } }),
    prisma.suki.count({ where: { active: false } }),
  ])

  if (activeCount + archivedCount === 0) {
    return (
      <EmptyState
        icon={<UsersIcon />}
        title="No suki yet"
        description="Add your regular customers, then send each one their order link."
        action={<AddSukiButton />}
      />
    )
  }

  const filters = [
    { label: 'Active', href: '/admin/suki', count: activeCount, current: !archived },
    { label: 'Archived', href: '/admin/suki?show=archived', count: archivedCount, current: archived },
  ]

  return (
    <>
      <nav aria-label="Active or archived" className="mb-4 flex gap-1">
        {filters.map((filter) => (
          <Link
            key={filter.label}
            href={filter.href}
            aria-current={filter.current ? 'page' : undefined}
            className={cn(
              'inline-flex h-8 items-center gap-1.5 rounded-md px-3 font-medium transition-colors',
              filter.current ? 'bg-accent text-accent-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
            )}
          >
            {filter.label}
            <span className="font-normal tabular-nums">{filter.count}</span>
          </Link>
        ))}
      </nav>

      {suki.length === 0 ? (
        archived ? (
          <p className="rounded-lg border border-dashed bg-card px-4 py-6 text-center text-muted-foreground">
            No archived suki. Archiving a suki turns off their order link and leaves them out of new orders.
          </p>
        ) : (
          <EmptyState
            icon={<UsersIcon />}
            title="No active suki"
            description="Add a suki, or reactivate one from Archived."
            action={<AddSukiButton />}
          />
        )
      ) : (
        <ul className="divide-y overflow-hidden rounded-lg border bg-card">
          {suki.map((row) => (
            <li key={row.id} className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:gap-4">
              <div className="min-w-0 flex-1">
                <p className="font-medium break-words">{row.name}</p>
                {row.note && (
                  <p className="line-clamp-2 break-words whitespace-pre-line text-muted-foreground">{row.note}</p>
                )}
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                {/* An archived suki's link no longer works: nothing to send them. */}
                {row.active && <CopyLinkButton token={row.token} />}
                <SukiDialog suki={row} trigger={<Button variant="outline" size="sm" />}>
                  <PencilIcon />
                  Edit
                  <span className="sr-only">{row.name}</span>
                </SukiDialog>
                {row.active ? (
                  <ActionButton
                    action={archiveSuki.bind(null, row.id)}
                    pendingLabel="Archiving…"
                    successMessage={`${row.name} archived`}
                    variant="ghost"
                  >
                    <ArchiveIcon />
                    Archive
                    <span className="sr-only">{row.name}</span>
                  </ActionButton>
                ) : (
                  <ActionButton
                    action={reactivateSuki.bind(null, row.id)}
                    pendingLabel="Reactivating…"
                    successMessage={`${row.name} reactivated`}
                  >
                    <ArchiveRestoreIcon />
                    Reactivate
                    <span className="sr-only">{row.name}</span>
                  </ActionButton>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
