import type { Metadata } from 'next'
import { Suspense } from 'react'
import { PencilIcon, PlusIcon, UsersIcon } from 'lucide-react'
import { EmptyState } from '@/components/empty-state'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { requireOwner } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { CopyLinkButton } from './copy-link-button'
import { SukiDialog } from './suki-dialog'

export const metadata: Metadata = { title: 'Suki' }

export default function SukiPage() {
  return (
    <>
      <PageHeader
        title="Suki"
        description="Your regular customers. Each has a personal link that opens the current week’s order."
        action={<AddSukiButton />}
      />
      <Suspense fallback={<Skeleton className="h-64 w-full rounded-lg" />}>
        <SukiList />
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

async function SukiList() {
  await requireOwner()
  const suki = await prisma.suki.findMany({
    orderBy: { name: 'asc' },
    select: { id: true, name: true, note: true, token: true },
  })

  if (suki.length === 0) {
    return (
      <EmptyState
        icon={<UsersIcon />}
        title="No suki yet"
        description="Add your regular customers, then send each one their order link."
        action={<AddSukiButton />}
      />
    )
  }

  return (
    <ul className="divide-y overflow-hidden rounded-lg border bg-card">
      {suki.map((row) => (
        <li key={row.id} className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:gap-4">
          <div className="min-w-0 flex-1">
            <p className="font-medium break-words">{row.name}</p>
            {row.note && (
              <p className="line-clamp-2 break-words whitespace-pre-line text-muted-foreground">{row.note}</p>
            )}
          </div>
          <div className="flex shrink-0 gap-2">
            <CopyLinkButton token={row.token} />
            <SukiDialog suki={row} trigger={<Button variant="outline" size="sm" />}>
              <PencilIcon />
              Edit
              <span className="sr-only">{row.name}</span>
            </SukiDialog>
          </div>
        </li>
      ))}
    </ul>
  )
}
