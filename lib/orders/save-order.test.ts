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
  prices: [{ itemId: 'carrots', item: { unit: 'kg' as const } }],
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
    prices: [...week.prices, { itemId: 'eggs', item: { unit: 'tray' as const } }],
  }

  it('for a line whose quantity is unchanged, and drops it for a changed one', async () => {
    prisma.order.findUnique.mockResolvedValue({
      packedAt: null,
      lines: [
        { itemId: 'carrots', quantity: new Decimal('1.5'), packedQuantity: new Decimal('1.25') },
        { itemId: 'eggs', quantity: new Decimal('1'), packedQuantity: new Decimal('0') },
      ],
    })
    const changed = { quantities: { carrots: '1.50', eggs: '2' }, note: null }
    await saveOrder({ by: 'owner', week: twoItemWeek, sukiId: 'suki-1', input: changed, now })
    const { update } = prisma.order.upsert.mock.calls[0][0]
    expect(update.lines.create).toEqual([
      { itemId: 'carrots', quantity: '1.500', packedQuantity: '1.250' },
      { itemId: 'eggs', quantity: '2.000', packedQuantity: null },
    ])
  })
})
