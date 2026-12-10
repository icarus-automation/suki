import { TZDate } from '@date-fns/tz'
import { describe, expect, it } from 'vitest'
import { parseQuantity } from '@/lib/core/quantity'
import { parseGramsPerPiece } from '@/lib/items/pieces'
import { MANILA } from '@/lib/core/time'
import { DEMO_ITEMS, DEMO_ORDERS, DEMO_SUKI, LATEST_DEMO_HOUR, WEEK_CREATED_AT, demoTimeline } from './demo-data'
import { seedTargetProblem } from './seed-guard'

/** An instant given as a Manila wall-clock time (month is 1-based). */
function manila(year: number, month: number, day: number, hour: number, minute = 0): Date {
  return new Date(new TZDate(year, month - 1, day, hour, minute, MANILA).getTime())
}

const HOUR = 3_600_000

describe('seedTargetProblem', () => {
  it('allows a database on localhost or 127.0.0.1', () => {
    expect(seedTargetProblem('postgresql://postgres:pw@localhost:5432/suki?schema=public')).toBeNull()
    expect(seedTargetProblem('postgresql://postgres:pw@127.0.0.1/suki')).toBeNull()
    expect(seedTargetProblem('postgres://postgres@localhost/suki?host=localhost')).toBeNull()
  })

  it('refuses any other host, and says why', () => {
    expect(seedTargetProblem('postgresql://postgres:pw@db.example.com:5432/suki')).toMatch(
      /^Not seeding: DATABASE_URL points to db\.example\.com\. The seed deletes all app data/,
    )
    expect(seedTargetProblem('postgresql://postgres:pw@10.0.0.5/suki')).toMatch(/points to 10\.0\.0\.5/)
    expect(seedTargetProblem('postgresql://postgres:pw@localhost.example.com/suki')).not.toBeNull()
  })

  it('refuses a host given in the query string, which the driver connects to instead', () => {
    expect(seedTargetProblem('postgresql://postgres:pw@localhost/suki?host=db.example.com')).toMatch(
      /points to db\.example\.com/,
    )
  })

  it('refuses a missing, unreadable or hostless URL', () => {
    expect(seedTargetProblem(undefined)).toMatch(/DATABASE_URL is not set/)
    expect(seedTargetProblem('')).toMatch(/DATABASE_URL is not set/)
    expect(seedTargetProblem('not a url')).toMatch(/not a valid connection URL/)
    expect(seedTargetProblem('postgresql:///suki')).toMatch(/names no host/)
  })
})

describe('demoTimeline', () => {
  const planned = [
    ...Object.values(WEEK_CREATED_AT),
    ...DEMO_ORDERS.flatMap((order) => [
      order.at,
      ...(order.packing ? [order.packing.at, order.packing.paidAt ?? order.packing.at] : []),
      ...(order.packing?.replacements ?? []).map((replacement) => replacement.at),
    ]),
  ].sort((a, b) => a - b)

  it('puts this week’s cutoff on the next Saturday 4:00 PM, and last week’s 7 days before', () => {
    const time = demoTimeline(manila(2026, 12, 9, 22, 15))
    expect(time.thisCutoff).toEqual(manila(2026, 12, 12, 16))
    expect(time.lastCutoff).toEqual(manila(2026, 12, 5, 16))
  })

  it('moves to the following Saturday at the cutoff itself', () => {
    expect(demoTimeline(manila(2026, 12, 12, 16)).thisCutoff).toEqual(manila(2026, 12, 19, 16))
  })

  it('keeps every time as planned when the seed runs on a Friday evening', () => {
    const time = demoTimeline(manila(2026, 12, 11, 20))
    expect(time.at(-50)).toEqual(manila(2026, 12, 3, 14))
    expect(time.at(19)).toEqual(manila(2026, 12, 6, 11))
    expect(time.at(LATEST_DEMO_HOUR)).toEqual(manila(2026, 12, 11, 18))
  })

  it('keeps last week’s packing and payments as planned on a Wednesday evening', () => {
    const time = demoTimeline(manila(2026, 12, 9, 22))
    expect(time.at(19)).toEqual(manila(2026, 12, 6, 11))
    expect(time.at(74)).toEqual(manila(2026, 12, 8, 18))
  })

  // Every hour of a whole cycle, from just after one cutoff to just before the next.
  const runs = Array.from({ length: 7 * 24 }, (_, i) => new Date(manila(2026, 12, 5, 16).getTime() + i * HOUR + 60_000))

  it.each(runs)('places every demo time after the cutoff before now, in order, when run at %s', (now) => {
    const time = demoTimeline(now)
    expect(time.thisCutoff.getTime()).toBeGreaterThan(now.getTime())
    expect(time.thisCutoff.getTime() - time.lastCutoff.getTime()).toBe(7 * 24 * HOUR)

    const placed = planned.map((hours) => time.at(hours).getTime())
    expect(placed).toEqual([...placed].sort((a, b) => a - b))
    for (const [i, hours] of planned.entries()) {
      expect(placed[i]).toBeLessThan(now.getTime())
      if (hours > 0) expect(placed[i]).toBeGreaterThan(time.lastCutoff.getTime())
    }
  })
})

describe('the demo data', () => {
  const itemByName = new Map(DEMO_ITEMS.map((item) => [item.name, item]))
  const lastWeek = DEMO_ORDERS.filter((order) => order.week === 'last')
  const thisWeek = DEMO_ORDERS.filter((order) => order.week === 'this')

  it('has 12 items, mostly by the kilo, some by the piece, and eggs by the tray', () => {
    expect(itemByName.size).toBe(12)
    const count = (unit: string) => DEMO_ITEMS.filter((item) => item.unit === unit).length
    expect(count('kg')).toBeGreaterThan(DEMO_ITEMS.length / 2)
    expect(count('piece')).toBeGreaterThan(0)
    expect(count('tray')).toBeGreaterThanOrEqual(1)
    expect(count('tray')).toBeLessThanOrEqual(2)
  })

  it('prices a few items differently in the two weeks', () => {
    const changed = DEMO_ITEMS.filter((item) => item.lastWeekPrice !== item.thisWeekPrice)
    expect(changed.length).toBeGreaterThanOrEqual(2)
    expect(changed.length).toBeLessThan(DEMO_ITEMS.length / 2)
  })

  it('has the five suki', () => {
    expect(DEMO_SUKI.map((suki) => suki.name)).toEqual([
      'Ace Gabriel Pasiliao',
      'Mikko Borja',
      'Lauren Tan',
      'Chester Luke Maligaso',
      'Han Bung Hi',
    ])
  })

  it('sets grams per piece on several kg items, and on no other unit', () => {
    const withGrams = DEMO_ITEMS.filter((item) => item.gramsPerPiece !== undefined)
    expect(withGrams.length).toBeGreaterThanOrEqual(3)
    for (const item of withGrams) {
      expect(item.unit, item.name).toBe('kg')
      expect(parseGramsPerPiece(String(item.gramsPerPiece)), item.name).toEqual({ ok: true, grams: item.gramsPerPiece })
    }
    expect(DEMO_ITEMS.some((item) => item.unit === 'kg' && item.gramsPerPiece === undefined)).toBe(true)
  })

  it('orders by the piece only kg items with grams per piece, in whole pieces', () => {
    for (const order of DEMO_ORDERS) {
      for (const [name, pieces] of Object.entries(order.pieces ?? {})) {
        const item = itemByName.get(name)
        expect(item?.unit, name).toBe('kg')
        expect(item?.gramsPerPiece, name).toBeDefined()
        expect(parseQuantity(pieces, 'piece').ok, `${order.suki}: ${pieces} ${name}`).toBe(true)
        // Each item is ordered one way, by the kilo or by the piece.
        expect(Object.keys(order.lines)).not.toContain(name)
      }
    }
  })

  it('orders by the piece in both weeks, and weighs one such line at packing', () => {
    for (const week of [lastWeek, thisWeek]) {
      expect(week.some((order) => Object.keys(order.pieces ?? {}).length > 0)).toBe(true)
    }
    const weighed = lastWeek.flatMap((order) =>
      Object.keys(order.pieces ?? {}).filter((name) => order.packing?.changes?.[name] !== undefined),
    )
    expect(weighed.length).toBeGreaterThanOrEqual(1)
  })

  it('orders, packs and replaces only defined items, in their unit’s steps', () => {
    for (const order of DEMO_ORDERS) {
      const amounts = [
        ...Object.entries(order.lines).map(([name, quantity]) => ({ name, quantity, use: 'order' as const })),
        ...Object.entries(order.packing?.changes ?? {}).map(([name, quantity]) => ({ name, quantity, use: 'pack' as const })),
        ...(order.packing?.replacements ?? []).map(({ item, quantity }) => ({ name: item, quantity, use: 'pack' as const })),
      ]
      for (const { name, quantity, use } of amounts) {
        const item = itemByName.get(name)
        expect(item, name).toBeDefined()
        expect(parseQuantity(quantity, item!.unit, use).ok, `${order.suki}: ${quantity} ${name}`).toBe(true)
      }
      const ordered = [...Object.keys(order.lines), ...Object.keys(order.pieces ?? {})]
      for (const name of Object.keys(order.packing?.changes ?? {})) expect(ordered).toContain(name)
    }
  })

  it('has every last-week order packed, four paid, one pahabol, and each packing case', () => {
    expect(new Set(lastWeek.map((order) => order.suki)).size).toBe(5)
    for (const order of lastWeek) {
      const items = Object.keys(order.lines).length + Object.keys(order.pieces ?? {}).length
      expect(items).toBeGreaterThanOrEqual(3)
      expect(items).toBeLessThanOrEqual(6)
      expect(order.packing).toBeDefined()
    }
    expect(lastWeek.filter((order) => order.packing?.paidAt !== undefined)).toHaveLength(4)
    // Pahabol: saved by the owner after the cutoff.
    expect(lastWeek.filter((order) => order.by === 'owner' && order.at > 0)).toHaveLength(1)
    expect(lastWeek.filter((order) => order.by === 'suki').every((order) => order.at < 0)).toBe(true)
    const changes = lastWeek.flatMap((order) =>
      Object.entries(order.packing?.changes ?? {}).map(([name, packed]) => ({ ordered: order.lines[name], packed })),
    )
    expect(changes.some(({ packed }) => Number(packed) === 0)).toBe(true)
    expect(changes.some(({ ordered, packed }) => Number(packed) > 0 && packed !== ordered)).toBe(true)
    expect(lastWeek.flatMap((order) => order.packing?.replacements ?? []).filter((r) => r.note.trim())).toHaveLength(1)
  })

  it('has two open orders this week, from two suki, not packed', () => {
    expect(thisWeek).toHaveLength(2)
    expect(new Set(thisWeek.map((order) => order.suki)).size).toBe(2)
    expect(thisWeek.every((order) => !order.packing && order.at > 0)).toBe(true)
  })

  it('stays within the planned hours', () => {
    const hours = [
      ...Object.values(WEEK_CREATED_AT),
      ...DEMO_ORDERS.flatMap((order) => [
        order.at,
        order.packing?.at ?? 0,
        order.packing?.paidAt ?? 0,
        ...(order.packing?.replacements ?? []).map((replacement) => replacement.at),
      ]),
    ]
    expect(Math.max(...hours)).toBe(LATEST_DEMO_HOUR)
    // Packed after it was ordered, replacements added before packing, paid after.
    for (const order of DEMO_ORDERS) {
      if (!order.packing) continue
      expect(order.packing.at).toBeGreaterThan(order.at)
      for (const replacement of order.packing.replacements ?? []) expect(replacement.at).toBeLessThan(order.packing.at)
      if (order.packing.paidAt !== undefined) expect(order.packing.paidAt).toBeGreaterThan(order.packing.at)
    }
  })
})
