// `pnpm db:seed`: replaces all app data with the demo in prisma/demo-data.ts. Every row is
// deleted first, so it refuses to run against anything but a local database. Re-runnable:
// each run gives the same data, with dates moved to the week it runs in.
import 'dotenv/config'
import type { Prisma } from '@/generated/prisma/client'
import type { Unit } from '@/generated/prisma/enums'
import { itemGramsPerPiece, itemSchema, sukiSchema, weekPricesSchema } from '@/app/admin/schemas'
import { newBillToken } from '@/lib/bills/bill-token'
import { prisma } from '@/lib/core/db'
import { formatPeso, sumLines } from '@/lib/core/money'
import { orderInputSchema, orderLines, savePolicy, type OrderItem } from '@/lib/orders/orders'
import { packedLines, parseReplacementQuantity, replacementInputSchema } from '@/lib/packing/packing'
import { formatQuantity } from '@/lib/core/quantity'
import { formatPieces } from '@/lib/items/pieces'
import { newSukiToken } from '@/lib/suki/suki-token'
import { supplierList } from '@/lib/supplier/supplier'
import { formatManila, formatWeekRange } from '@/lib/core/time'
import { getWeekBills } from '@/lib/bills/week-bills'
import { DEMO_ITEMS, DEMO_ORDERS, DEMO_SUKI, WEEK_CREATED_AT, demoTimeline, type DemoTimeline } from './demo-data'
import { seedTargetProblem } from './seed-guard'

type Tx = Prisma.TransactionClient

async function main() {
  const problem = seedTargetProblem(process.env.DATABASE_URL)
  if (problem) {
    console.error(problem)
    process.exitCode = 1
    return
  }

  const time = demoTimeline(new Date())
  // One transaction: if anything fails, the database is left exactly as it was.
  const { removed, weeks, suki } = await prisma.$transaction(
    async (tx) => {
      const removed = await deleteAppData(tx)
      return { removed, ...(await insertDemo(tx, time)) }
    },
    { maxWait: 10_000, timeout: 60_000 },
  )
  await printSummary(removed, weeks, suki)
}

/**
 * Deletes every row of app data, children first. The owner's sign-in lives in Clerk, not
 * here, so it is untouched. Item photos stay in the R2 bucket: the seed never touches R2.
 */
async function deleteAppData(tx: Tx) {
  const photos = await tx.item.count({ where: { photoKey: { not: null } } })
  const bills = await tx.bill.deleteMany()
  await tx.replacementLine.deleteMany()
  await tx.orderLine.deleteMany()
  const orders = await tx.order.deleteMany()
  await tx.weekPrice.deleteMany()
  const weeks = await tx.week.deleteMany()
  const suki = await tx.suki.deleteMany()
  const items = await tx.item.deleteMany()
  return { items: items.count, suki: suki.count, weeks: weeks.count, orders: orders.count, bills: bills.count, photos }
}

/** A value that must exist, by name, or the demo data has a typo. */
function named<T>(map: ReadonlyMap<string, T>, name: string): T {
  const value = map.get(name)
  if (value === undefined) throw new Error(`The demo data names "${name}", which it does not define.`)
  return value
}

/**
 * Inserts the demo. Every value goes through the check the app's own forms and actions use,
 * and is stored the way they store it, so the app reads it back exactly as its own data.
 */
async function insertDemo(tx: Tx, time: DemoTimeline) {
  const items = await tx.item.createManyAndReturn({
    data: DEMO_ITEMS.map(({ name, unit, gramsPerPiece }) => {
      const item = itemSchema.parse({ name, unit, active: true, gramsPerPiece: gramsPerPiece?.toString() ?? '' })
      return { name: item.name, unit: item.unit, active: item.active, gramsPerPiece: itemGramsPerPiece(item) }
    }),
    select: { id: true, name: true, unit: true, gramsPerPiece: true },
  })
  const itemByName = new Map(items.map((item) => [item.name, item]))
  const itemById = new Map<string, OrderItem>(items.map((item) => [item.id, item]))
  // Item names to ids, for amounts given by item name.
  const byItemId = (amounts: Record<string, string>) =>
    Object.fromEntries(Object.entries(amounts).map(([name, amount]) => [named(itemByName, name).id, amount]))

  const suki = await tx.suki.createManyAndReturn({
    data: DEMO_SUKI.map((demo) => {
      const { name, note } = sukiSchema.parse({ name: demo.name, note: demo.note ?? '' })
      return { name, note: note || null, token: newSukiToken() }
    }),
    select: { id: true, name: true, token: true },
  })
  const sukiByName = new Map(suki.map((row) => [row.name, row]))

  const weeks = {
    last: await tx.week.create({
      data: { cutoffAt: time.lastCutoff, createdAt: time.at(WEEK_CREATED_AT.last) },
      select: { id: true, cutoffAt: true },
    }),
    this: await tx.week.create({
      data: { cutoffAt: time.thisCutoff, createdAt: time.at(WEEK_CREATED_AT.this) },
      select: { id: true, cutoffAt: true },
    }),
  }

  // Every item is on sale both weeks.
  for (const key of ['last', 'this'] as const) {
    const { weekId, prices } = weekPricesSchema.parse({
      weekId: weeks[key].id,
      prices: byItemId(
        Object.fromEntries(
          DEMO_ITEMS.map((item) => [item.name, key === 'last' ? item.lastWeekPrice : item.thisWeekPrice]),
        ),
      ),
    })
    await tx.weekPrice.createMany({
      data: Object.entries(prices).map(([itemId, unitPrice]) => ({ weekId, itemId, unitPrice })),
    })
  }

  for (const demo of DEMO_ORDERS) {
    const week = weeks[demo.week]
    const createdAt = time.at(demo.at)
    const fail = (problem: string) => new Error(`Demo order for ${demo.suki}: ${problem}`)

    // As saveOrder checks it: whether this editor may save then, and every quantity.
    const policy = savePolicy(demo.by, week, createdAt)
    if (!policy.allowed) throw fail(`a ${demo.by} cannot save it at ${createdAt.toISOString()}.`)
    const input = orderInputSchema.parse({
      weekId: week.id,
      quantities: byItemId({ ...demo.lines, ...demo.pieces }),
      byPiece: Object.keys(demo.pieces ?? {}).map((name) => named(itemByName, name).id),
      note: demo.note ?? '',
    })
    const ordered = orderLines(input.quantities, itemById, input.byPiece)
    if (!ordered.ok) throw fail(JSON.stringify(ordered.problems))
    const lines = ordered.lines.map((line) => ({ ...line, unit: named(itemById, line.itemId).unit }))

    // As savePacking checks it: only packed amounts that differ from the order are stored.
    const packed = new Map<string, string | null>()
    if (demo.packing) {
      const result = packedLines(byItemId(demo.packing.changes ?? {}), lines)
      if (!result.ok) throw fail(JSON.stringify(result.problems))
      for (const line of result.lines) packed.set(line.itemId, line.packedQuantity?.toFixed(3) ?? null)
    }

    // As addReplacement checks it.
    const replacements = (demo.packing?.replacements ?? []).map((replacement) => {
      const item = named(itemByName, replacement.item)
      const { note } = replacementInputSchema.parse({ itemId: item.id, quantity: replacement.quantity, note: replacement.note })
      const quantity = parseReplacementQuantity(replacement.quantity, item.unit)
      if (!quantity.ok) throw fail(quantity.error)
      return { itemId: item.id, quantity: quantity.quantity.toFixed(3), note, createdAt: time.at(replacement.at) }
    })

    const packedAt = demo.packing ? time.at(demo.packing.at) : null
    const paidAt = demo.packing?.paidAt === undefined ? null : time.at(demo.packing.paidAt)
    await tx.order.create({
      data: {
        weekId: week.id,
        sukiId: named(sukiByName, demo.suki).id,
        note: input.note,
        pahabol: policy.pahabol,
        createdAt,
        // Marking an order packed is the last change to it, as in the app.
        updatedAt: packedAt ?? createdAt,
        packedAt,
        // Amounts go to Postgres as decimal strings, never as JS numbers.
        lines: {
          create: lines.map(({ itemId, quantity, orderedPieces }) => ({
            itemId,
            quantity: quantity.toFixed(3),
            orderedPieces,
            packedQuantity: packed.get(itemId) ?? null,
          })),
        },
        replacements: { create: replacements },
        // Marking an order packed gives it its bill.
        ...(packedAt && { bill: { create: { token: newBillToken(), createdAt: packedAt, paidAt } } }),
      },
    })
  }

  return { weeks, suki }
}

/**
 * What was made, read back through the code the app's own pages use, so every amount here
 * is the one the Bills, Sales and Supplier list pages show.
 */
async function printSummary(
  removed: Awaited<ReturnType<typeof deleteAppData>>,
  weeks: Record<'last' | 'this', { id: string; cutoffAt: Date }>,
  suki: { name: string; token: string }[],
) {
  const pad = Math.max(...suki.map((row) => row.name.length)) + 2
  const out: string[] = []

  out.push(
    `Removed the old data: ${removed.items} items, ${removed.suki} suki, ${removed.weeks} weeks, ${removed.orders} orders, ${removed.bills} bills.`,
  )
  if (removed.photos > 0) {
    out.push(`${removed.photos} item photo${removed.photos === 1 ? '' : 's'} stay in the R2 bucket; the seed does not touch R2.`)
  }
  out.push(`Added ${DEMO_ITEMS.length} items and ${suki.length} suki.`)

  const last = await getWeekBills(weeks.last.id)
  if (!last) throw new Error('Last week is missing after seeding.')
  out.push(
    '',
    `Last week, ${formatWeekRange(weeks.last.cutoffAt)}: orders closed ${formatManila(weeks.last.cutoffAt)} (Manila).`,
  )
  for (const { order, bill, amounts } of last.bills) {
    const marks = [
      bill.paidAt ? `paid ${formatManila(bill.paidAt)}` : 'unpaid',
      order.pahabol && 'pahabol',
      amounts.lines.some((line) => !line.available) && 'not available line',
      amounts.lines.some((line) => line.available && line.changed && line.orderedPieces === null) && 'packed amount changed',
      amounts.lines.some((line) => line.orderedPieces !== null) && 'ordered by the piece, billed as weighed',
      amounts.replacements.length > 0 && 'replacement',
    ].filter(Boolean)
    out.push(`  ${order.suki.name.padEnd(pad)}${formatPeso(amounts.total).padStart(11)}  /b/${bill.token}  ${marks.join(', ')}`)
  }
  const billed = sumLines(last.bills.map(({ amounts }) => amounts.total))
  const paid = sumLines(last.bills.filter(({ bill }) => bill.paidAt).map(({ amounts }) => amounts.total))
  out.push(`  Billed ${formatPeso(billed)}, paid ${formatPeso(paid)}, unpaid ${formatPeso(billed.minus(paid))}.`)

  const current = await prisma.week.findUniqueOrThrow({
    where: { id: weeks.this.id },
    select: {
      orders: {
        orderBy: { suki: { name: 'asc' } },
        select: {
          suki: { select: { name: true } },
          lines: { select: { quantity: true, orderedPieces: true, item: { select: { id: true, name: true, unit: true } } } },
          replacements: { select: { quantity: true, item: { select: { id: true, name: true, unit: true } } } },
        },
      },
    },
  })
  const source = ({
    quantity,
    orderedPieces,
    item,
  }: {
    quantity: Prisma.Decimal
    orderedPieces?: number | null
    item: { id: string; name: string; unit: Unit }
  }) => ({ itemId: item.id, name: item.name, unit: item.unit, quantity, orderedPieces })
  out.push(
    '',
    `This week, ${formatWeekRange(weeks.this.cutoffAt)}: orders open until ${formatManila(weeks.this.cutoffAt)} (Manila).`,
    `  Orders from ${current.orders.map((order) => order.suki.name).join(' and ')}, not packed yet. Supplier list:`,
    ...supplierList(
      current.orders.flatMap((order) => order.lines.map(source)),
      current.orders.flatMap((order) => order.replacements.map(source)),
    ).map(
      (line) =>
        `    ${line.name} — ${formatQuantity(line.total, line.unit)}${line.pieces > 0 ? ` (includes ${formatPieces(line.pieces)} est.)` : ''}`,
    ),
    '',
    'Order links (no sign-in):',
    ...suki.map((row) => `  ${row.name.padEnd(pad)}/o/${row.token}`),
  )
  console.log(out.join('\n'))
}

main()
  .catch((error) => {
    console.error(error)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
