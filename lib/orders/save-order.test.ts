import Decimal from 'decimal.js'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// Saving as the owner, with the database replaced.
const prisma = vi.hoisted(() => ({ order: { upsert: vi.fn(), deleteMany: vi.fn(), findUnique: vi.fn() } }))
vi.mock('server-only', () => ({}))
vi.mock('@/lib/core/db', () => ({ prisma }))

const { saveOrder } = await import('./save-order')

// Orders close Sat Dec 12, 2026, 4:00 PM Manila = 08:00 UTC.
const week = {
  id: 'week-1',
  cutoffAt: new Date('2026-12-12T08:00:00.000Z'),
  prices: [{ itemId: 'carrots', item: { unit: 'kg' as const, gramsPerPiece: 110 } }],
}
const input = { quantities: { carrots: '1.5' }, note: null }

beforeEach(() => {
  prisma.order.upsert.mockResolvedValue({})
  prisma.order.findUnique.mockResolvedValue(null)
})

afterEach(() => {
  vi.clearAllMocks()
})

describe('saveOrder by the owner', () => {
  it('saves after the cutoff and marks the order pahabol', async () => {
    const now = new Date('2026-12-12T08:00:00.000Z')
    expect(await saveOrder({ by: 'owner', week, sukiId: 'suki-1', input, now })).toEqual({
      ok: true,
      removed: false,
    })
    const { create, update } = prisma.order.upsert.mock.calls[0][0]
    expect(create.pahabol).toBe(true)
    expect(update.pahabol).toBe(true)
  })

  it('leaves the pahabol flag alone before the cutoff', async () => {
    const now = new Date('2026-12-12T07:59:00.000Z')
    await saveOrder({ by: 'owner', week, sukiId: 'suki-1', input, now })
    const { create, update } = prisma.order.upsert.mock.calls[0][0]
    expect(create.pahabol).toBe(false)
    // Not cleared: an order already marked pahabol stays so.
    expect(update).not.toHaveProperty('pahabol')
  })

  it('still checks the quantities', async () => {
    const now = new Date('2026-12-13T00:00:00.000Z')
    const result = await saveOrder({ by: 'owner', week, sukiId: 'suki-1', input: { ...input, quantities: { carrots: '0.3' } }, now })
    expect(result.ok).toBe(false)
    expect(prisma.order.upsert).not.toHaveBeenCalled()
  })
})

describe('saveOrder on a packed order', () => {
  const now = new Date('2026-12-13T00:00:00.000Z')

  it('is refused until the owner reopens it, with nothing written', async () => {
    prisma.order.findUnique.mockResolvedValue({ packedAt: new Date('2026-12-12T10:00:00.000Z'), lines: [] })
    expect(await saveOrder({ by: 'owner', week, sukiId: 'suki-1', input, now })).toEqual({
      ok: false,
      error: 'This order is packed. Reopen it on the Packing page to change it.',
    })
    const emptied = { ...input, quantities: { carrots: '' } }
    expect((await saveOrder({ by: 'owner', week, sukiId: 'suki-1', input: emptied, now })).ok).toBe(false)
    expect(prisma.order.upsert).not.toHaveBeenCalled()
    expect(prisma.order.deleteMany).not.toHaveBeenCalled()
  })
})

describe('saveOrder keeps packed amounts', () => {
  const now = new Date('2026-12-13T00:00:00.000Z')
  const twoItemWeek = {
    ...week,
    prices: [...week.prices, { itemId: 'eggs', item: { unit: 'tray' as const, gramsPerPiece: null } }],
  }

  it('for a line whose quantity is unchanged, and drops it for a changed one', async () => {
    prisma.order.findUnique.mockResolvedValue({
      packedAt: null,
      lines: [
        { itemId: 'carrots', quantity: new Decimal('1.5'), orderedPieces: null, packedQuantity: new Decimal('1.25') },
        { itemId: 'eggs', quantity: new Decimal('1'), orderedPieces: null, packedQuantity: new Decimal('0') },
      ],
    })
    const changed = { quantities: { carrots: '1.50', eggs: '2' }, note: null }
    await saveOrder({ by: 'owner', week: twoItemWeek, sukiId: 'suki-1', input: changed, now })
    const { update } = prisma.order.upsert.mock.calls[0][0]
    expect(update.lines.create).toEqual([
      { itemId: 'carrots', quantity: '1.500', orderedPieces: null, packedQuantity: '1.250' },
      { itemId: 'eggs', quantity: '2.000', orderedPieces: null, packedQuantity: null },
    ])
  })

  it('for the same pieces, and drops it when switching between kg and pieces', async () => {
    prisma.order.findUnique.mockResolvedValue({
      packedAt: null,
      lines: [{ itemId: 'carrots', quantity: new Decimal('1.000'), orderedPieces: 10, packedQuantity: new Decimal('1.085') }],
    })
    // The carrots' grams per piece went from 100 to 110: the same 10 pieces, a new estimate.
    await saveOrder({ by: 'owner', week, sukiId: 'suki-1', input: { quantities: { carrots: '10' }, byPiece: ['carrots'], note: null }, now })
    expect(prisma.order.upsert.mock.calls[0][0].update.lines.create).toEqual([
      { itemId: 'carrots', quantity: '1.100', orderedPieces: 10, packedQuantity: '1.085' },
    ])

    // Now 1 kg: the same weight, but ordered differently.
    await saveOrder({ by: 'owner', week, sukiId: 'suki-1', input: { quantities: { carrots: '1' }, note: null }, now })
    expect(prisma.order.upsert.mock.calls[1][0].update.lines.create).toEqual([
      { itemId: 'carrots', quantity: '1.000', orderedPieces: null, packedQuantity: null },
    ])
  })
})

describe('saveOrder by the piece', () => {
  it('stores the pieces and their estimated kg', async () => {
    const now = new Date('2026-12-12T07:00:00.000Z')
    const input = { quantities: { carrots: '3' }, byPiece: ['carrots'], note: null }
    expect(await saveOrder({ by: 'owner', week, sukiId: 'suki-1', input, now })).toEqual({ ok: true, removed: false })
    // 3 × 110 g = 0.33 kg.
    expect(prisma.order.upsert.mock.calls[0][0].create.lines.create).toEqual([
      { itemId: 'carrots', quantity: '0.330', orderedPieces: 3, packedQuantity: null },
    ])
  })

  it('refuses pieces of an item that has no grams per piece', async () => {
    const now = new Date('2026-12-12T07:00:00.000Z')
    const kgOnly = { ...week, prices: [{ itemId: 'carrots', item: { unit: 'kg' as const, gramsPerPiece: null } }] }
    const input = { quantities: { carrots: '3' }, byPiece: ['carrots'], note: null }
    expect(await saveOrder({ by: 'owner', week: kgOnly, sukiId: 'suki-1', input, now })).toEqual({
      ok: false,
      error: 'Check the highlighted amounts.',
      problems: { carrots: 'This item is now ordered by the kilo only. Switch to kg.' },
    })
    expect(prisma.order.upsert).not.toHaveBeenCalled()
  })
})
