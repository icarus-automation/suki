'use client'

import { useState, type ReactNode } from 'react'
import { ChevronDownIcon } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, Line, LineChart, XAxis, YAxis } from 'recharts'
import type { Unit } from '@/generated/prisma/enums'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ChartContainer, ChartTooltip, type ChartConfig } from '@/components/ui/chart'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

// The dashboard's charts. As on the Sales page, amounts arrive as whole centavos, so nothing
// is plotted from float arithmetic, and every amount shown is a label formatted on the
// server from the exact decimal. Only the axis ticks are formatted here.

/** A week on a chart: its short name for the axis, e.g. "Dec 10", and its whole range. */
export type ChartWeek = { weekId: string; label: string; range: string }

/** One week's sales: bar heights in centavos, and the amounts to show. */
export type SalesWeekPoint = ChartWeek & {
  paid: number
  unpaid: number
  billedLabel: string
  paidLabel: string
  unpaidLabel: string
  orders: number
  paidOrders: number
}

/** An item's price in one week: the point's height in centavos, and the price to show. */
export type PriceCell = { centavos: number; label: string }

export type PriceTrendItem = {
  id: string
  name: string
  unit: Unit
  /** The price each week, in the order of the chart's weeks; null where the item was not on sale. */
  prices: (PriceCell | null)[]
}

const pesoTick = {
  compact: new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP',
    notation: 'compact',
    maximumFractionDigits: 1,
  }),
  whole: new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP', maximumFractionDigits: 0 }),
  exact: new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' }),
}

/** A sales axis tick, short: "₱950", "₱12.5K". */
function salesTick(centavos: number): string {
  return pesoTick.compact.format(centavos / 100)
}

/** A price axis tick: "₱80", or "₱77.50" between whole pesos. */
function priceTick(centavos: number): string {
  return (centavos % 100 === 0 ? pesoTick.whole : pesoTick.exact).format(centavos / 100)
}

/** Room above the plot, so the top tick's label is not cut in half. */
const MARGIN = { top: 8, right: 8, bottom: 0, left: 0 }

/** A week's short name on the x-axis; the axis keys weeks by id, so two years' "Dec 10" stay apart. */
function weekAxis(weeks: readonly ChartWeek[]) {
  const labels = new Map(weeks.map((week) => [week.weekId, week.label]))
  return {
    dataKey: 'weekId',
    tickFormatter: (weekId: string) => labels.get(weekId) ?? '',
    tickLine: false,
    axisLine: false,
    tickMargin: 8,
    // Skips labels that would collide, and keeps the first and last inside the chart.
    interval: 'preserveStartEnd',
    minTickGap: 12,
  } as const
}

/** The tooltip's box, as the chart wrapper draws its own. */
function TooltipBox({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="grid min-w-44 gap-1.5 rounded-lg border border-border/50 bg-background px-2.5 py-1.5 text-xs shadow-xl">
      <p className="font-medium">{title}</p>
      <dl className="grid gap-1">{children}</dl>
    </div>
  )
}

function TooltipRow({ color, label, value }: { color?: string; label: string; value: string }) {
  return (
    <div className="flex items-center gap-2">
      {color && <span aria-hidden className="size-2.5 shrink-0 rounded-[2px]" style={{ background: color }} />}
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="ml-auto pl-3 font-medium text-foreground tabular-nums">{value}</dd>
    </div>
  )
}

/** The data point under the pointer, from a tooltip's payload. */
function hovered<T>(active: boolean | undefined, payload: ReadonlyArray<{ payload?: unknown }> | undefined) {
  return active ? (payload?.[0]?.payload as T | undefined) : undefined
}

/** A chart's figures as a table, folded away under the chart: the same numbers without color or hover. */
function TableView({ children }: { children: ReactNode }) {
  return (
    <Collapsible className="mt-4 border-t pt-3">
      <CollapsibleTrigger className="group inline-flex items-center gap-1.5 rounded-md font-medium text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50">
        <ChevronDownIcon aria-hidden className="size-4 transition-transform group-data-[panel-open]:rotate-180" />
        Table view
      </CollapsibleTrigger>
      <CollapsibleContent className="h-(--collapsible-panel-height) overflow-hidden transition-[height] duration-200 ease-out data-[ending-style]:h-0 data-[starting-style]:h-0 motion-reduce:transition-none">
        <div className="mt-3 overflow-hidden rounded-lg border">{children}</div>
      </CollapsibleContent>
    </Collapsible>
  )
}

const salesConfig = {
  paid: { label: 'Paid', color: 'var(--chart-1)' },
  unpaid: { label: 'Unpaid', color: 'var(--chart-2)' },
} satisfies ChartConfig

/**
 * Billed per week, oldest week on the left, as stacked bars: paid at the bottom, unpaid on
 * top. The tooltip adds the week's total and its orders.
 */
export function SalesTrendChart({ weeks }: { weeks: SalesWeekPoint[] }) {
  return (
    <div>
      <ChartContainer config={salesConfig} className="aspect-auto h-64 w-full">
        <BarChart data={weeks} margin={MARGIN} barCategoryGap="24%">
          <CartesianGrid vertical={false} />
          <XAxis {...weekAxis(weeks)} />
          <YAxis
            width="auto"
            tickLine={false}
            axisLine={false}
            tickMargin={4}
            tickCount={5}
            allowDecimals={false}
            tickFormatter={salesTick}
          />
          <ChartTooltip
            cursor={false}
            content={({ active, payload }) => {
              const week = hovered<SalesWeekPoint>(active, payload)
              if (!week) return null
              return (
                <TooltipBox title={week.range}>
                  <TooltipRow color="var(--color-paid)" label="Paid" value={week.paidLabel} />
                  <TooltipRow color="var(--color-unpaid)" label="Unpaid" value={week.unpaidLabel} />
                  <div className="mt-0.5 grid gap-1 border-t pt-1.5">
                    <TooltipRow label="Total billed" value={week.billedLabel} />
                    <TooltipRow label="Orders" value={`${week.orders} packed · ${week.paidOrders} paid`} />
                  </div>
                </TooltipBox>
              )
            }}
          />
          {(['paid', 'unpaid'] as const).map((key) => (
            <Bar
              key={key}
              dataKey={key}
              stackId="billed"
              fill={`var(--color-${key})`}
              radius={4}
              maxBarSize={48}
              // The surface-colored gap between the two parts, as on the Sales page.
              stroke="var(--card)"
              strokeWidth={2}
              isAnimationActive={false}
            />
          ))}
        </BarChart>
      </ChartContainer>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1" aria-label="Legend">
        {(['paid', 'unpaid'] as const).map((key) => (
          <li key={key} className="flex items-center gap-2">
            <span aria-hidden className="size-2.5 rounded-[2px]" style={{ background: salesConfig[key].color }} />
            {salesConfig[key].label}
          </li>
        ))}
      </ul>
      <TableView>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Week</TableHead>
              <TableHead className="text-right">Billed</TableHead>
              <TableHead className="text-right">Paid</TableHead>
              <TableHead className="text-right">Unpaid</TableHead>
              <TableHead className="text-right">Orders</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {[...weeks].reverse().map((week) => (
              <TableRow key={week.weekId}>
                <TableCell>{week.range}</TableCell>
                <TableCell className="text-right tabular-nums">{week.billedLabel}</TableCell>
                <TableCell className="text-right tabular-nums">{week.paidLabel}</TableCell>
                <TableCell className="text-right tabular-nums">{week.unpaidLabel}</TableCell>
                <TableCell className="text-right tabular-nums">{week.orders}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableView>
    </div>
  )
}

const priceConfig = { price: { label: 'Price', color: 'var(--chart-1)' } } satisfies ChartConfig

/** One week of the price chart. Price is null where the item was not on sale: the line breaks there. */
type PriceRow = ChartWeek & { price: number | null; priceLabel: string | null }

/**
 * An item's price each week, picked from the active items. Starts on `defaultItemId` and
 * keeps the owner's pick when the range changes. Weeks the item was not on sale leave a gap
 * in the line; every priced week has its own dot, so a week priced alone still shows.
 */
export function PriceTrend({
  weeks,
  items,
  defaultItemId,
}: {
  weeks: ChartWeek[]
  items: PriceTrendItem[]
  defaultItemId: string
}) {
  const [pickedId, setPickedId] = useState<string | null>(null)
  const item = items.find((option) => option.id === pickedId) ?? items.find((option) => option.id === defaultItemId)
  if (!item) return null

  const rows: PriceRow[] = weeks.map((week, index) => ({
    ...week,
    price: item.prices[index]?.centavos ?? null,
    priceLabel: item.prices[index]?.label ?? null,
  }))
  const priced = rows.some((row) => row.price !== null)

  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-heading text-base font-semibold">Price trend</CardTitle>
        <CardDescription>
          {item.name}’s price per {item.unit} each week. A gap is a week it was not on sale.
        </CardDescription>
        <CardAction>
          <Select
            items={items.map((option) => ({ value: option.id, label: option.name }))}
            value={item.id}
            onValueChange={(id) => {
              if (id) setPickedId(id)
            }}
          >
            <SelectTrigger aria-label="Item" className="w-36 bg-background sm:w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {items.map((option) => (
                <SelectItem key={option.id} value={option.id}>
                  {option.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </CardAction>
      </CardHeader>
      <CardContent>
        {priced ? (
          <ChartContainer config={priceConfig} className="aspect-auto h-56 w-full">
            <LineChart data={rows} margin={{ ...MARGIN, right: 12 }}>
              <CartesianGrid vertical={false} />
              <XAxis {...weekAxis(weeks)} />
              <YAxis
                width="auto"
                tickLine={false}
                axisLine={false}
                tickMargin={4}
                tickCount={5}
                allowDecimals={false}
                domain={['auto', 'auto']}
                tickFormatter={priceTick}
              />
              <ChartTooltip
                // Also on weeks with no price, to say it was not on sale.
                filterNull={false}
                content={({ active, payload }) => {
                  const row = hovered<PriceRow>(active, payload)
                  if (!row) return null
                  return (
                    <TooltipBox title={row.range}>
                      {row.priceLabel === null ? (
                        <TooltipRow label="Price" value="Not on sale" />
                      ) : (
                        <TooltipRow color="var(--color-price)" label="Price" value={`${row.priceLabel} per ${item.unit}`} />
                      )}
                    </TooltipBox>
                  )
                }}
              />
              <Line
                dataKey="price"
                type="linear"
                stroke="var(--color-price)"
                strokeWidth={2}
                connectNulls={false}
                dot={{ r: 4, fill: 'var(--color-price)', stroke: 'var(--card)', strokeWidth: 2 }}
                activeDot={{ r: 5, fill: 'var(--color-price)', stroke: 'var(--card)', strokeWidth: 2 }}
                isAnimationActive={false}
              />
            </LineChart>
          </ChartContainer>
        ) : (
          <p className="flex h-56 items-center justify-center rounded-lg border border-dashed px-6 text-center text-muted-foreground">
            {item.name} was not on sale in these weeks.
          </p>
        )}
        <TableView>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Week</TableHead>
                <TableHead className="text-right">Price per {item.unit}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {[...rows].reverse().map((row) => (
                <TableRow key={row.weekId}>
                  <TableCell>{row.range}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {row.priceLabel ?? <span className="text-muted-foreground">Not on sale</span>}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableView>
      </CardContent>
    </Card>
  )
}
