import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ChevronRightIcon, PackageCheckIcon } from 'lucide-react'
import { EmptyState } from '@/components/empty-state'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { prisma } from '@/lib/core/db'
import { formatManila, formatWeekRange } from '@/lib/core/time'
import { WeekHeader } from '../week-pages'

/** Every order of one week, to pack or packed. The caller has already checked for the owner. */
export async function WeekPacking({ weekId }: { weekId: string }) {
  const week = await prisma.week.findUnique({
    where: { id: weekId },
    select: {
      id: true,
      cutoffAt: true,
      orders: {
        orderBy: { suki: { name: 'asc' } },
        select: {
          id: true,
          pahabol: true,
          packedAt: true,
          suki: { select: { id: true, name: true } },
          _count: { select: { lines: true, replacements: true } },
        },
      },
    },
  })
  if (!week) notFound()

  const toPack = week.orders.filter((order) => !order.packedAt)
  const packed = week.orders.filter((order) => order.packedAt)

  const header = <WeekHeader title="Packing" week={week} basePath="/admin/packing" />

  if (week.orders.length === 0) {
    return (
      <>
        {header}
        <EmptyState
          icon={<PackageCheckIcon />}
          title="No orders to pack"
          description={`Orders for the week of ${formatWeekRange(week.cutoffAt)} appear here once your suki order.`}
          action={
            <Link href={`/admin/orders/${week.id}`} className={buttonVariants()}>
              Go to Orders
            </Link>
          }
        />
      </>
    )
  }

  const href = (sukiId: string) => `/admin/packing/${week.id}/${sukiId}`

  return (
    <>
      {header}
      <div className="space-y-8">
        <Card>
          <CardContent>
            <dl className="grid gap-6 sm:grid-cols-2">
              <div>
                <dt className="text-muted-foreground">Packed</dt>
                <dd className="mt-1 text-lg font-semibold">
                  {packed.length} of {week.orders.length} {week.orders.length === 1 ? 'order' : 'orders'}
                </dd>
                <dd className="text-muted-foreground">Each packed order has a bill.</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">To pack</dt>
                <dd className="mt-1 text-lg font-semibold">{toPack.length}</dd>
              </div>
            </dl>
          </CardContent>
        </Card>

        {[
          { id: 'to-pack', title: 'To pack', orders: toPack, empty: 'Every order is packed.' },
          { id: 'packed', title: 'Packed', orders: packed, empty: 'No orders packed yet.' },
        ].map((group) => (
          <section key={group.id} aria-labelledby={group.id} className="space-y-3">
            <h2 id={group.id} className="font-heading text-base font-semibold">
              {group.title} <span className="font-normal text-muted-foreground">({group.orders.length})</span>
            </h2>
            {group.orders.length === 0 ? (
              <p className="rounded-lg border border-dashed bg-card px-4 py-6 text-center text-muted-foreground">
                {group.empty}
              </p>
            ) : (
              <ul className="divide-y overflow-hidden rounded-lg border bg-card">
                {group.orders.map((order) => {
                  const { lines, replacements } = order._count
                  return (
                    <li key={order.id}>
                      <Link
                        href={href(order.suki.id)}
                        className="flex items-center gap-4 px-4 py-3 transition-colors hover:bg-muted/50"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="flex flex-wrap items-center gap-2 font-medium break-words">
                            {order.suki.name}
                            {order.pahabol && <Badge>Pahabol</Badge>}
                          </p>
                          <p className="text-muted-foreground">
                            {lines} {lines === 1 ? 'item' : 'items'}
                            {replacements > 0 && ` · ${replacements} ${replacements === 1 ? 'replacement' : 'replacements'}`}
                            {order.packedAt && ` · packed ${formatManila(order.packedAt)}`}
                          </p>
                        </div>
                        {order.packedAt ? (
                          <Badge variant="soft">Packed</Badge>
                        ) : (
                          <Badge variant="outline">To pack</Badge>
                        )}
                        <ChevronRightIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                      </Link>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        ))}
      </div>
    </>
  )
}
