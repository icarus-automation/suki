import type { Unit } from '@/generated/prisma/enums'
import type { OrderEditor } from '@/lib/orders/orders'
import { nextCutoff } from '@/lib/core/time'

// What `pnpm db:seed` fills the app with for a demo: two weeks with every feature in use.
// Prices are sample values for the demo, not real ones. Quantities and prices are written
// as typed into the app's forms; the seed checks them with the same rules the forms use.

/**
 * An item, and its price per unit in each of the two weeks. A kg item with `gramsPerPiece`
 * (a typical Philippine market piece, in grams) can also be ordered by the piece.
 */
export type DemoItem = { name: string; unit: Unit; lastWeekPrice: string; thisWeekPrice: string; gramsPerPiece?: number }

export const DEMO_ITEMS: readonly DemoItem[] = [
  { name: 'Ampalaya', unit: 'kg', lastWeekPrice: '120.00', thisWeekPrice: '130.00', gramsPerPiece: 200 },
  { name: 'Cabbage', unit: 'piece', lastWeekPrice: '65.00', thisWeekPrice: '65.00' },
  { name: 'Carrots', unit: 'kg', lastWeekPrice: '110.00', thisWeekPrice: '110.00', gramsPerPiece: 110 },
  { name: 'Eggplant', unit: 'kg', lastWeekPrice: '95.00', thisWeekPrice: '85.00', gramsPerPiece: 125 },
  { name: 'Eggs, large', unit: 'tray', lastWeekPrice: '250.00', thisWeekPrice: '260.00' },
  { name: 'Garlic', unit: 'kg', lastWeekPrice: '165.50', thisWeekPrice: '165.50' },
  { name: 'Kalabasa', unit: 'kg', lastWeekPrice: '60.00', thisWeekPrice: '60.00' },
  { name: 'Pineapple', unit: 'piece', lastWeekPrice: '85.00', thisWeekPrice: '85.00' },
  { name: 'Potatoes', unit: 'kg', lastWeekPrice: '95.00', thisWeekPrice: '95.00', gramsPerPiece: 90 },
  { name: 'Red onions', unit: 'kg', lastWeekPrice: '150.00', thisWeekPrice: '140.00' },
  { name: 'Tomatoes', unit: 'kg', lastWeekPrice: '80.00', thisWeekPrice: '92.50', gramsPerPiece: 100 },
  { name: 'Upo', unit: 'piece', lastWeekPrice: '55.00', thisWeekPrice: '55.00' },
]

export const DEMO_SUKI: readonly { name: string; note: string | null }[] = [
  { name: 'Ace Gabriel Pasiliao', note: 'Tower 2, unit 1508. Leave with the lobby guard.' },
  { name: 'Mikko Borja', note: null },
  { name: 'Lauren Tan', note: 'Prefers Monday delivery, after 6 PM.' },
  { name: 'Chester Luke Maligaso', note: 'Blue gate near the chapel. Call when outside.' },
  { name: 'Han Bung Hi', note: null },
]

/**
 * One order. Times are hours after last week's cutoff (Saturday 4:00 PM), negative before it:
 * -50 is Thursday 2:00 PM, 20 is Sunday noon, 72 is Tuesday 4:00 PM, 142 is this week's Friday
 * 2:00 PM. Items are named; amounts are as typed.
 */
export type DemoOrder = {
  week: 'last' | 'this'
  suki: string
  /** Who saved it. As in the app, the owner saving after the cutoff makes it pahabol. */
  by: OrderEditor
  at: number
  note?: string
  /** The ordered quantity of each item, in its unit. */
  lines: Record<string, string>
  /** Items ordered by the piece, with how many: kg items with grams per piece only. */
  pieces?: Record<string, string>
  /** Left out: not packed yet. */
  packing?: {
    at: number
    /** Packed amounts that differ from the order, kg as weighed. 0: not available. */
    changes?: Record<string, string>
    /** Free items added in place of ones that could not be had. Added before `at`. */
    replacements?: { item: string; quantity: string; note: string; at: number }[]
    /** When the bill was marked paid. Left out: unpaid. */
    paidAt?: number
  }
}

export const DEMO_ORDERS: readonly DemoOrder[] = [
  // Last week: every order packed and billed, four bills paid and one not.
  {
    week: 'last',
    suki: 'Ace Gabriel Pasiliao',
    by: 'suki',
    at: -50,
    note: 'Ripe tomatoes please, they are for sauce.',
    lines: { Tomatoes: '1', 'Red onions': '0.5', Garlic: '0.25', 'Eggs, large': '1', Cabbage: '1' },
    // The tomatoes came out heavier than ordered, weighed to the gram.
    packing: { at: 19, changes: { Tomatoes: '1.18' }, paidAt: 46 },
  },
  {
    week: 'last',
    suki: 'Mikko Borja',
    by: 'suki',
    at: -28,
    lines: { Eggplant: '1', Ampalaya: '0.5', Kalabasa: '1.5', Potatoes: '1' },
    // No eggplant that week: packed at 0, with a free upo in its place.
    packing: {
      at: 20,
      changes: { Eggplant: '0' },
      replacements: [{ item: 'Upo', quantity: '1', note: 'For the eggplant', at: 19.5 }],
      paidAt: 50,
    },
  },
  {
    week: 'last',
    suki: 'Chester Luke Maligaso',
    by: 'suki',
    at: -20,
    note: 'Please deliver after 5 PM.',
    lines: {
      Tomatoes: '0.5',
      Potatoes: '2',
      Carrots: '1',
      'Red onions': '1',
      'Eggs, large': '2',
      Upo: '1',
    },
    packing: { at: 22, changes: { Potatoes: '1.75' }, paidAt: 74 },
  },
  {
    week: 'last',
    suki: 'Han Bung Hi',
    by: 'suki',
    at: -6,
    lines: { Cabbage: '2', Ampalaya: '0.25', Tomatoes: '0.75' },
    // Five carrots, about 0.55 kg; the five packed weighed 0.585 kg, which is what the bill uses.
    pieces: { Carrots: '5' },
    packing: { at: 23, changes: { Carrots: '0.585' } },
  },
  {
    // Sent by message after orders closed, so the owner added it: a pahabol order.
    week: 'last',
    suki: 'Lauren Tan',
    by: 'owner',
    at: 3,
    lines: { Pineapple: '2', Carrots: '0.75', Garlic: '0.5' },
    packing: { at: 21, paidAt: 70 },
  },

  // This week: ordering is open, two orders in, nothing packed yet.
  {
    week: 'this',
    suki: 'Lauren Tan',
    by: 'suki',
    at: 142,
    lines: { Tomatoes: '1', 'Eggs, large': '1', Garlic: '0.25' },
    pieces: { Ampalaya: '3' },
  },
  {
    week: 'this',
    suki: 'Chester Luke Maligaso',
    by: 'suki',
    at: 146,
    note: 'After 5 PM again, thanks!',
    lines: { Tomatoes: '0.5', Potatoes: '1.5', 'Eggs, large': '1', Kalabasa: '1' },
    pieces: { Carrots: '10' },
  },
]

/** When the owner created each week, on its Thursday morning: in hours, as above. */
export const WEEK_CREATED_AT = { last: -56, this: 112 } as const

const HOUR = 3_600_000
const WEEK = 7 * 24 * HOUR

/** The latest time used above, in hours after last week's cutoff. */
export const LATEST_DEMO_HOUR = 146

export type DemoTimeline = {
  /** This week's cutoff: the first Saturday 4:00 PM Manila time after now. */
  thisCutoff: Date
  /** Last week's: exactly 7 days earlier. */
  lastCutoff: Date
  /**
   * The instant `hours` after last week's cutoff (before it when negative). Always before
   * now, and in the same order as the hours.
   */
  at: (hours: number) => Date
}

/**
 * The demo's dates, relative to when the seed runs. Everything after last week's cutoff has
 * already happened by `now`. Run on a Friday evening, every time is as planned. Run earlier
 * in the week, the times up to three quarters of the way from the cutoff to now stay as
 * planned (on a Wednesday, all of last week's packing and payments), and the later ones are
 * squeezed, in order, into the rest of that time.
 */
export function demoTimeline(now: Date): DemoTimeline {
  const thisCutoff = nextCutoff(now)
  // Manila has no daylight saving time, so 7 × 24 hours earlier is also Saturday 4:00 PM there.
  const lastCutoff = new Date(thisCutoff.getTime() - WEEK)

  const elapsed = (now.getTime() - lastCutoff.getTime()) / HOUR
  const fits = elapsed > LATEST_DEMO_HOUR
  const keep = fits ? Infinity : elapsed * 0.75
  const end = elapsed * 0.98
  const place = (hours: number) =>
    hours <= keep ? hours : keep + ((hours - keep) * (end - keep)) / (LATEST_DEMO_HOUR - keep)

  return { thisCutoff, lastCutoff, at: (hours) => new Date(lastCutoff.getTime() + place(hours) * HOUR) }
}
