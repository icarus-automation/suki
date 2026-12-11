'use client'

import { useSyncExternalStore } from 'react'
import { Bar, BarChart, LabelList, XAxis, YAxis } from 'recharts'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'

// The Sales page's charts. Bar lengths arrive as whole numbers (thousandths of a unit,
// centavos), so nothing is plotted from float arithmetic; every figure shown is a label
// already formatted on the server from the exact decimal.

/** One item's packed quantity sold: `amount` sets the bar's length, `label` is what is shown. */
export type SoldItem = { name: string; amount: number; label: string }

/** The items sold in one unit, under their heading, e.g. "By the kilo". */
export type SoldGroup = { key: string; title: string; items: SoldItem[] }

const soldConfig = { amount: { label: 'Sold', color: 'var(--chart-1)' } } satisfies ChartConfig

const ROW_HEIGHT = 36
const TICK_FONT_SIZE = 13
/** Space between an item's name and its bar. */
const TICK_GAP = 10
/** Room for the value printed at a bar's tip, e.g. "0.88 kg" or "12 pieces". */
const VALUE_ROOM = 72
/** Names longer than this are cut short on the axis. The tooltip shows them whole. */
const MAX_TICK_CHARS = 18

/** An item's name as its axis label: whole, or cut short with an ellipsis. */
function tickLabel(name: string): string {
  const chars = Array.from(name.trim())
  if (chars.length <= MAX_TICK_CHARS) return chars.join('')
  return `${chars
    .slice(0, MAX_TICK_CHARS - 1)
    .join('')
    .trimEnd()}…`
}

/** A width for the labels before the browser can measure them: wide enough for most names. */
function estimateWidth(labels: readonly string[]): number {
  return Math.max(0, ...labels.map((label) => label.length)) * TICK_FONT_SIZE * 0.62
}

let measuring: CanvasRenderingContext2D | null = null

/** The widest of `labels` in the axis font, as the browser draws it. */
function measureWidth(labels: readonly string[]): number {
  measuring ??= document.createElement('canvas').getContext('2d')
  if (!measuring) return estimateWidth(labels)
  measuring.font = `${TICK_FONT_SIZE}px ${getComputedStyle(document.body).fontFamily}`
  const context = measuring
  return Math.max(0, ...labels.map((label) => context.measureText(label).width))
}

/** Measures again once a web font loads, since names are wider in DM Sans than in its fallback. */
function subscribeToFonts(onChange: () => void) {
  document.fonts.addEventListener('loadingdone', onChange)
  return () => document.fonts.removeEventListener('loadingdone', onChange)
}

/** The width of the name column: the widest name, as drawn, plus the gap to the bars. */
function useLabelWidth(labels: readonly string[]): number {
  const width = useSyncExternalStore(
    subscribeToFonts,
    () => measureWidth(labels),
    () => estimateWidth(labels),
  )
  return Math.ceil(width) + TICK_GAP
}

/** An item's name on the axis, cut short if very long, with the whole name on hover. */
function NameTick({
  x,
  y,
  payload,
  className,
}: {
  x?: number | string
  y?: number | string
  payload?: { value?: unknown }
  className?: string
}) {
  const name = String(payload?.value ?? '')
  return (
    <text x={x} y={y} dy="0.355em" textAnchor="end" fontSize={TICK_FONT_SIZE} className={className}>
      <title>{name}</title>
      {tickLabel(name)}
    </text>
  )
}

/**
 * Packed quantity sold per item: one chart per unit, since kilos, pieces and trays do not
 * share a scale. The charts share one name column, wide enough for every name, so their
 * bars start in line.
 */
export function SoldCharts({ groups }: { groups: SoldGroup[] }) {
  const labelWidth = useLabelWidth(groups.flatMap((group) => group.items.map((item) => tickLabel(item.name))))
  return groups.map((group) => (
    <section key={group.key} aria-label={group.title} className="space-y-2">
      <h3 className="font-medium text-muted-foreground">{group.title}</h3>
      <SoldChart items={group.items} labelWidth={labelWidth} />
    </section>
  ))
}

/** One unit's items as ranked horizontal bars. Every bar carries its value at the tip. */
function SoldChart({ items, labelWidth }: { items: SoldItem[]; labelWidth: number }) {
  return (
    <ChartContainer config={soldConfig} className="aspect-auto w-full" style={{ height: items.length * ROW_HEIGHT }}>
      <BarChart
        data={items}
        layout="vertical"
        // A little room on the left, so no name's first letter touches the edge.
        margin={{ top: 0, right: VALUE_ROOM, bottom: 0, left: 4 }}
        barCategoryGap={8}
      >
        <XAxis type="number" dataKey="amount" hide domain={[0, 'dataMax']} />
        <YAxis
          type="category"
          dataKey="name"
          width={labelWidth}
          tickLine={false}
          tickSize={0}
          tickMargin={TICK_GAP}
          axisLine={false}
          interval={0}
          tick={(props) => <NameTick {...props} />}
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
