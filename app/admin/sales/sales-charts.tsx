'use client'

import { Bar, BarChart, LabelList, XAxis, YAxis } from 'recharts'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'

// The Sales page's charts. Bar lengths arrive as whole numbers (thousandths of a unit,
// centavos), so nothing is plotted from float arithmetic; every figure shown is a label
// already formatted on the server from the exact decimal.

/** One item's packed quantity sold: `amount` sets the bar's length, `label` is what is shown. */
export type SoldItem = { name: string; amount: number; label: string }

const soldConfig = { amount: { label: 'Sold', color: 'var(--chart-1)' } } satisfies ChartConfig

const ROW_HEIGHT = 36

/**
 * Packed quantity sold per item, as ranked horizontal bars. One chart per unit, since
 * kilos, pieces and trays do not share a scale. Every bar carries its value at the tip.
 */
export function SoldChart({ items }: { items: SoldItem[] }) {
  const longestName = Math.max(...items.map((item) => item.name.length))
  const labelWidth = Math.min(160, Math.max(64, longestName * 7.5))

  return (
    <ChartContainer config={soldConfig} className="aspect-auto w-full" style={{ height: items.length * ROW_HEIGHT }}>
      <BarChart data={items} layout="vertical" margin={{ top: 0, right: 72, bottom: 0, left: 0 }} barCategoryGap={8}>
        <XAxis type="number" dataKey="amount" hide domain={[0, 'dataMax']} />
        <YAxis
          type="category"
          dataKey="name"
          width={labelWidth}
          tickLine={false}
          axisLine={false}
          tick={{ fontSize: 13 }}
        />
        <ChartTooltip
          cursor={false}
          content={
            <ChartTooltipContent
              hideLabel
              formatter={(_value, _name, entry) => (
                <span className="flex gap-3">
                  <span className="text-muted-foreground">{(entry.payload as SoldItem).name}</span>
                  <span className="font-medium text-foreground tabular-nums">{(entry.payload as SoldItem).label}</span>
                </span>
              )}
            />
          }
        />
        <Bar dataKey="amount" fill="var(--color-amount)" radius={[0, 4, 4, 0]} maxBarSize={20}>
          <LabelList dataKey="label" position="right" offset={8} className="fill-foreground" fontSize={12} />
        </Bar>
      </BarChart>
    </ChartContainer>
  )
}

/** An amount of money: `centavos` sets the segment's width, `label` is the formatted peso amount. */
export type PaidPart = { centavos: number; label: string; share: string }

const paidConfig = {
  paid: { label: 'Paid', color: 'var(--chart-1)' },
  unpaid: { label: 'Unpaid', color: 'var(--chart-2)' },
} satisfies ChartConfig

/** Text on a segment: white on the dark green, near-black on the light one. */
const SEGMENT_TEXT = { paid: '#FFFFFF', unpaid: '#0F2A1A' }

/**
 * Paid versus unpaid amounts as one segmented bar: each part's share printed on it where
 * it fits, a legend of names below, and the amounts in the tooltip.
 */
export function PaidChart({ paid, unpaid }: { paid: PaidPart; unpaid: PaidPart }) {
  const data = [{ name: 'Billed', paid: paid.centavos, unpaid: unpaid.centavos }]
  const parts = { paid, unpaid }

  return (
    <div>
      <ChartContainer config={paidConfig} className="aspect-auto h-7 w-full" initialDimension={{ width: 320, height: 28 }}>
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 0, bottom: 0, left: 0 }} barCategoryGap={0}>
          <XAxis type="number" hide domain={[0, paid.centavos + unpaid.centavos]} />
          <YAxis type="category" dataKey="name" hide />
          <ChartTooltip
            cursor={false}
            content={
              <ChartTooltipContent
                hideLabel
                formatter={(_value, name, entry) => {
                  const key = name === 'unpaid' ? 'unpaid' : 'paid'
                  return (
                    <span className="flex items-center gap-2">
                      <span className="size-2.5 shrink-0 rounded-[2px]" style={{ background: entry.color }} />
                      <span className="text-muted-foreground">{paidConfig[key].label}</span>
                      <span className="ml-auto font-medium text-foreground tabular-nums">{parts[key].label}</span>
                    </span>
                  )
                }}
              />
            }
          />
          {(['paid', 'unpaid'] as const).map((key) => (
            <Bar
              key={key}
              dataKey={key}
              stackId="billed"
              fill={`var(--color-${key})`}
              radius={4}
              // The surface-colored gap between the two parts.
              stroke="var(--card)"
              strokeWidth={2}
              isAnimationActive={false}
            >
              <LabelList
                dataKey={key}
                content={({ x, y, width, height }) => {
                  const w = Number(width)
                  // Printed only where it fits with room to spare.
                  if (!(w > 48)) return null
                  return (
                    <text
                      x={Number(x) + 8}
                      y={Number(y) + Number(height) / 2}
                      dominantBaseline="central"
                      fill={SEGMENT_TEXT[key]}
                      fontSize={12}
                      fontWeight={600}
                    >
                      {parts[key].share}
                    </text>
                  )
                }}
              />
            </Bar>
          ))}
        </BarChart>
      </ChartContainer>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1" aria-label="Legend">
        {(['paid', 'unpaid'] as const).map((key) => (
          <li key={key} className="flex items-center gap-2">
            <span aria-hidden className="size-2.5 rounded-[2px]" style={{ background: `var(--chart-${key === 'paid' ? 1 : 2})` }} />
            {paidConfig[key].label}
          </li>
        ))}
      </ul>
    </div>
  )
}
