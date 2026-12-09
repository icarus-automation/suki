import Link from 'next/link'
import type { ReactNode } from 'react'
import { CalendarDaysIcon } from 'lucide-react'
import { EmptyState } from '@/components/empty-state'
import { PageHeader } from '@/components/page-header'
import { buttonVariants } from '@/components/ui/button'
import { requireOwner } from '@/lib/core/auth'
import { prisma } from '@/lib/core/db'
import { formatWeekRange } from '@/lib/core/time'
import { WeekPicker, type WeekOption } from './week-picker'

// Shared by the week-by-week admin pages (supplier list, packing, bills, sales). Each has
// its own URL for the current week, /admin/<section>, and one per week, /admin/<section>/<weekId>.

/**
 * A section's page for the current week (the latest one, as on /prices), or an empty
 * state when there are no weeks yet.
 */
export async function CurrentWeek({
  title,
  description,
  children,
}: {
  title: string
  description: string
  children: (weekId: string) => ReactNode
}) {
  await requireOwner()
  const week = await prisma.week.findFirst({ orderBy: { cutoffAt: 'desc' }, select: { id: true } })
  if (week) return children(week.id)

  return (
    <>
      <PageHeader title={title} description={description} />
      <EmptyState
        icon={<CalendarDaysIcon />}
        title="No weeks yet"
        description="Create a week and set its prices."
        action={
          <Link href="/admin" className={buttonVariants()}>
            Go to Weeks
          </Link>
        }
      />
    </>
  )
}

/** The week picker's choices: the latest weeks, newest first, plus `week` if it is older than those. */
async function weekOptions(week: { id: string; cutoffAt: Date }): Promise<WeekOption[]> {
  const recent = await prisma.week.findMany({ orderBy: { cutoffAt: 'desc' }, take: 12, select: { id: true, cutoffAt: true } })
  const weeks = recent.some((option) => option.id === week.id) ? recent : [...recent, week]
  return weeks.map((option) => ({
    value: option.id,
    label: `${formatWeekRange(option.cutoffAt)}${option.id === recent[0]?.id ? ' (current)' : ''}`,
  }))
}

/** The shared page header of a week's page, with the week picker as its action. */
export async function WeekHeader({
  title,
  week,
  basePath,
  description,
  badge,
}: {
  title: string
  week: { id: string; cutoffAt: Date }
  /** The section's path: the picker opens `basePath`/<weekId>. */
  basePath: string
  description?: ReactNode
  badge?: ReactNode
}) {
  return (
    <PageHeader
      title={title}
      badge={badge}
      description={description ?? `Week of ${formatWeekRange(week.cutoffAt)}.`}
      action={<WeekPicker basePath={basePath} value={week.id} weeks={await weekOptions(week)} />}
    />
  )
}
