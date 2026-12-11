import Link from 'next/link'
import type Decimal from 'decimal.js'
import { ArrowDownIcon, ArrowUpIcon, CalendarDaysIcon, CarrotIcon } from 'lucide-react'
import { EmptyState } from '@/components/empty-state'
import { buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { formatPeso } from '@/lib/core/money'
import { formatWeekRange, formatWeekStart } from '@/lib/core/time'
import {
  cropAvailability,
  defaultTrendItem,
  fulfillmentPercent,
  priceTrend,
  salesTrend,
  totalSales,
  type CropAvailability,
  type TrendItem,
  type TrendWeek,
} from '@/lib/trends/trends'
import { PriceTrend, SalesTrendChart, type ChartWeek, type PriceTrendItem, type SalesWeekPoint } from './trend-charts'

// The dashboard's content, from the weeks and items it is given: it reads nothing itself.

function plural(count: number, noun: string): string {
  return `${count} ${count === 1 ? noun : `${noun}s`}`
}

/** An amount in whole centavos, to size a chart's mark. Exact: amounts have two decimals. */
function centavos(amount: Decimal): number {
  return amount.times(100).toNumber()
}

/** The weeks shown, in words, e.g. "8 weeks, from the week of Oct 22 to the week of Dec 10." */
function describeWeeks(weeks: readonly ChartWeek[]): string {
  const first = weeks[0]
  const last = weeks[weeks.length - 1]
  return weeks.length === 1
    ? `The week of ${first.range}.`
    : `${weeks.length} weeks, from the week of ${first.label} to the week of ${last.label}.`
}

/** The dashboard for the weeks of a range, newest or oldest first, and the active items by name. */
export function DashboardView({ weeks, items }: { weeks: readonly TrendWeek[]; items: readonly TrendItem[] }) {
  if (weeks.length === 0) {
    return (
      <EmptyState
        icon={<CalendarDaysIcon />}
        title="No weeks yet"
        description="Trends appear here once you create weeks, set their prices and pack orders."
        action={
          <Link href="/admin" className={buttonVariants()}>
            Go to Weeks
          </Link>
        }
      />
    )
  }

  const sales = salesTrend(weeks)
  const totals = totalSales(sales)
  // Oldest week first, as in every trend below.
  const chartWeeks: ChartWeek[] = sales.map((week) => ({
    weekId: week.weekId,
    label: formatWeekStart(week.cutoffAt),
    range: formatWeekRange(week.cutoffAt),
  }))
  const salesPoints: SalesWeekPoint[] = sales.map((week, index) => ({
    ...chartWeeks[index],
    paid: centavos(week.paid),
    unpaid: centavos(week.unpaid),
    billedLabel: formatPeso(week.billed),
    paidLabel: formatPeso(week.paid),
    unpaidLabel: formatPeso(week.unpaid),
    orders: week.orders,
    paidOrders: week.paidOrders,
  }))

  const crops = cropAvailability(weeks, items)
  const defaultItemId = defaultTrendItem(crops)
  const priceItems: PriceTrendItem[] = items.map((item) => ({
    ...item,
    prices: priceTrend(weeks, item.id).map(({ price }) =>
      price === null ? null : { centavos: centavos(price), label: formatPeso(price) },
    ),
  }))

  const unpaidOrders = totals.orders - totals.paidOrders
  const stats = [
    { label: 'Total billed', value: formatPeso(totals.billed), note: plural(totals.orders, 'bill') },
    {
      label: 'Paid',
      value: formatPeso(totals.paid),
      note: totals.orders === 0 ? 'No bills yet' : `${totals.paidOrders} of ${totals.orders} paid`,
    },
    {
      label: 'Unpaid',
      value: formatPeso(totals.unpaid),
      note: totals.orders === 0 ? 'No bills yet' : unpaidOrders === 0 ? 'All paid' : `${unpaidOrders} still to pay`,
    },
    { label: 'Packed orders', value: String(totals.orders), note: `over ${plural(weeks.length, 'week')}` },
  ]

  return (
    <div className="space-y-10 transition-opacity group-has-[[data-pending]]/dashboard:opacity-60">
      <section aria-labelledby="sales-trends" className="space-y-4">
        <div>
          <h2 id="sales-trends" className="font-heading text-base font-semibold">
            Sales trends
          </h2>
          <p className="text-muted-foreground">{describeWeeks(chartWeeks)}</p>
        </div>

        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {stats.map((stat) => (
            <div key={stat.label} className="rounded-lg border bg-card px-4 py-3">
              <dt className="text-muted-foreground">{stat.label}</dt>
              <dd className="mt-1 text-xl font-semibold">{stat.value}</dd>
              <dd className="text-muted-foreground">{stat.note}</dd>
            </div>
          ))}
        </dl>

        <Card>
          <CardHeader>
            <CardTitle className="font-heading text-base font-semibold">Billed per week</CardTitle>
            <CardDescription>Packed orders’ bills, paid and unpaid. Free replacements are ₱0.00.</CardDescription>
          </CardHeader>
          <CardContent>
            {totals.orders === 0 ? (
              <ChartNote>No orders were packed in these weeks. Sales appear once you mark orders packed.</ChartNote>
            ) : totals.billed.isZero() ? (
              <ChartNote>Every bill in these weeks is ₱0.00.</ChartNote>
            ) : (
              <SalesTrendChart weeks={salesPoints} />
            )}
          </CardContent>
        </Card>
      </section>

      <section aria-labelledby="crop-trends" className="space-y-4">
        <div>
          <h2 id="crop-trends" className="font-heading text-base font-semibold">
            Crop availability & price trend
          </h2>
          <p className="text-muted-foreground">Active items over the same weeks.</p>
        </div>

        {defaultItemId === null ? (
          <EmptyState
            icon={<CarrotIcon />}
            title="No active items"
            description="Add an item, or turn one back on from Items."
            action={
              <Link href="/admin/items" className={buttonVariants()}>
                Go to Items
              </Link>
            }
          />
        ) : (
          <>
            <PriceTrend weeks={chartWeeks} items={priceItems} defaultItemId={defaultItemId} />
            <AvailabilityTable rows={crops} latestWeekId={chartWeeks[chartWeeks.length - 1].weekId} />
          </>
        )}
      </section>
    </div>
  )
}

/** Stands in for a chart with nothing to plot, at the chart's height. */
function ChartNote({ children }: { children: string }) {
  return (
    <p className="flex h-64 items-center justify-center rounded-lg border border-dashed px-6 text-center text-muted-foreground">
      {children}
    </p>
  )
}

/** Each active item over the weeks: latest price and its change, weeks on sale, and lines packed. */
function AvailabilityTable({ rows, latestWeekId }: { rows: CropAvailability[]; latestWeekId: string }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-heading text-base font-semibold">Crop availability</CardTitle>
        <CardDescription>
          Latest price and its change from the week before it was on sale, weeks on sale, and the share of order
          lines packed rather than marked not available.
        </CardDescription>
      </CardHeader>
      <CardContent className="px-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-4">Item</TableHead>
              <TableHead className="px-2 text-right sm:px-4">Latest price</TableHead>
              <TableHead className="px-2 text-right sm:px-4">On sale</TableHead>
              <TableHead className="pr-4 pl-2 text-right sm:pl-4">Fulfilled</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => {
              const percent = fulfillmentPercent(row)
              const lines = row.packedLines + row.unavailableLines
              return (
                <TableRow key={row.item.id}>
                  <TableCell className="pl-4 align-top whitespace-normal">
                    <span className="block font-medium">{row.item.name}</span>
                    <span className="block text-muted-foreground">per {row.item.unit}</span>
                  </TableCell>
                  <TableCell className="px-2 text-right align-top tabular-nums sm:px-4">
                    {row.latest ? (
                      <>
                        <span className="block font-medium">{formatPeso(row.latest.price)}</span>
                        <PriceChange change={row.change} />
                        {row.latest.weekId !== latestWeekId && (
                          <span className="block text-muted-foreground">Week of {formatWeekStart(row.latest.cutoffAt)}</span>
                        )}
                      </>
                    ) : (
                      <>
                        <span className="block text-muted-foreground">—</span>
                        <span className="block text-muted-foreground">Not on sale</span>
                      </>
                    )}
                  </TableCell>
                  <TableCell className="px-2 text-right align-top tabular-nums sm:px-4">
                    <span className="block font-medium">
                      {row.weeksOffered} of {row.totalWeeks}
                    </span>
                    <span className="block text-muted-foreground">{row.totalWeeks === 1 ? 'week' : 'weeks'}</span>
                  </TableCell>
                  <TableCell className="pr-4 pl-2 text-right align-top tabular-nums sm:pl-4">
                    {percent === null ? (
                      <>
                        <span className="block text-muted-foreground">—</span>
                        <span className="block text-muted-foreground">No orders</span>
                      </>
                    ) : (
                      <>
                        <span className="block font-medium">{percent}%</span>
                        <span className="block text-muted-foreground">
                          {row.packedLines} of {plural(lines, 'line')}
                        </span>
                      </>
                    )}
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  )
}

/** A price's change from the week before it was on sale: an arrow and the amount, never color alone. */
function PriceChange({ change }: { change: Decimal | null }) {
  if (change === null) return <span className="block text-muted-foreground">First price</span>
  if (change.isZero()) return <span className="block text-muted-foreground">No change</span>
  const Arrow = change.isPositive() ? ArrowUpIcon : ArrowDownIcon
  return (
    <span className="flex items-center justify-end gap-0.5 text-muted-foreground">
      <Arrow aria-hidden className="size-3.5" />
      <span className="sr-only">{change.isPositive() ? 'Up' : 'Down'}</span>
      {formatPeso(change.abs())}
    </span>
  )
}

export function DashboardSkeleton() {
  return (
    <div className="space-y-10">
      <div className="space-y-4">
        <Skeleton className="h-10 w-72 max-w-full" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[0, 1, 2, 3].map((key) => (
            <Skeleton key={key} className="h-21.5 rounded-lg" />
          ))}
        </div>
        <Skeleton className="h-96 w-full rounded-lg" />
      </div>
      <div className="space-y-4">
        <Skeleton className="h-10 w-72 max-w-full" />
        <Skeleton className="h-96 w-full rounded-lg" />
      </div>
    </div>
  )
}
