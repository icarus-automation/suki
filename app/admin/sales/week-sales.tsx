import Link from 'next/link'
import { notFound } from 'next/navigation'
import Decimal from 'decimal.js'
import { ChartColumnIcon } from 'lucide-react'
import type { Unit } from '@/generated/prisma/enums'
import { EmptyState } from '@/components/empty-state'
import { buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { formatPeso, sumLines } from '@/lib/core/money'
import { formatQuantity } from '@/lib/core/quantity'
import { getWeekBills } from '@/lib/bills/week-bills'
import { WeekHeader } from '../week-pages'
import { PaidChart, SoldChart, type SoldItem } from './sales-charts'

const UNIT_TITLES: Record<Unit, string> = { kg: 'By the kilo', piece: 'By the piece', tray: 'By the tray' }
const UNITS: Unit[] = ['kg', 'piece', 'tray']

/** A share of a whole as a whole percent, e.g. "62%". */
function percent(part: Decimal, whole: Decimal): string {
  return whole.isZero() ? '0%' : `${part.div(whole).times(100).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toString()}%`
}

/**
 * One week's sales, from its bills (packed orders only): billed, paid and unpaid totals,
 * how much of each item was sold, and paid versus unpaid. Reads the same bills as the
 * Bills page, so the totals match it. The caller has already checked for the owner.
 */
export async function WeekSales({ weekId }: { weekId: string }) {
  const data = await getWeekBills(weekId)
  if (!data) notFound()
  const { week, bills, toPack } = data

  const header = <WeekHeader title="Sales" week={week} basePath="/admin/sales" />

  if (bills.length === 0) {
    return (
      <>
        {header}
        <EmptyState
          icon={<ChartColumnIcon />}
          title="No sales yet"
          description="Sales appear here once you mark orders packed."
          action={
            <Link href={`/admin/packing/${week.id}`} className={buttonVariants()}>
              Go to Packing
            </Link>
          }
        />
      </>
    )
  }

  const paidBills = bills.filter(({ bill }) => bill.paidAt !== null)
  const billed = sumLines(bills.map(({ amounts }) => amounts.total))
  const paid = sumLines(paidBills.map(({ amounts }) => amounts.total))
  const unpaid = billed.minus(paid)

  // Packed quantity sold per item: lines packed above zero. Replacements are free, not sold.
  const sold = new Map<string, { name: string; unit: Unit; quantity: Decimal }>()
  for (const { amounts } of bills) {
    for (const line of amounts.lines) {
      if (!line.available) continue
      const current = sold.get(line.itemId) ?? { name: line.name, unit: line.unit, quantity: new Decimal(0) }
      sold.set(line.itemId, { ...current, quantity: current.quantity.plus(line.packed) })
    }
  }
  const soldByUnit = UNITS.map((unit) => ({
    unit,
    items: [...sold.values()]
      .filter((item) => item.unit === unit)
      .sort((a, b) => b.quantity.comparedTo(a.quantity) || a.name.localeCompare(b.name))
      .map(
        (item): SoldItem => ({
          name: item.name,
          // Thousandths of a unit: a whole number, exact as a JS number.
          amount: item.quantity.times(1000).toNumber(),
          label: formatQuantity(item.quantity, item.unit),
        }),
      ),
  })).filter((group) => group.items.length > 0)

  const centavos = (amount: Decimal) => amount.times(100).toNumber()
  const unpaidCount = bills.length - paidBills.length

  const stats = [
    { label: 'Total billed', value: formatPeso(billed), note: `${bills.length} ${bills.length === 1 ? 'bill' : 'bills'}` },
    { label: 'Paid', value: formatPeso(paid), note: `${paidBills.length} of ${bills.length} paid` },
    { label: 'Unpaid', value: formatPeso(unpaid), note: `${unpaidCount} still to pay` },
    {
      label: 'Bills',
      value: String(bills.length),
      note: toPack > 0 ? `${toPack} ${toPack === 1 ? 'order' : 'orders'} still to pack` : 'Every order is billed',
    },
  ]

  return (
    <>
      {header}
      <div className="space-y-6">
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
            <CardTitle className="font-heading text-base font-semibold">Paid and unpaid</CardTitle>
            <CardDescription>Share of the {formatPeso(billed)} billed this week.</CardDescription>
          </CardHeader>
          <CardContent>
            {billed.isZero() ? (
              <p className="text-muted-foreground">Every bill is ₱0.00, so there is no paid or unpaid share.</p>
            ) : (
              <PaidChart
                paid={{ centavos: centavos(paid), label: formatPeso(paid), share: percent(paid, billed) }}
                unpaid={{ centavos: centavos(unpaid), label: formatPeso(unpaid), share: percent(unpaid, billed) }}
              />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="font-heading text-base font-semibold">Sold per item</CardTitle>
            <CardDescription>Packed quantity on this week’s bills. Free replacements are not counted.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {soldByUnit.length === 0 ? (
              <p className="text-muted-foreground">Nothing was packed on this week’s bills.</p>
            ) : (
              soldByUnit.map((group) => (
                <section key={group.unit} aria-label={UNIT_TITLES[group.unit]} className="space-y-2">
                  <h3 className="font-medium text-muted-foreground">{UNIT_TITLES[group.unit]}</h3>
                  <SoldChart items={group.items} />
                </section>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </>
  )
}
