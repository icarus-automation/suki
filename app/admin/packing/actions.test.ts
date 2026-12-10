import Decimal from 'decimal.js'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// The owner's packing action, run as the server runs it, with sign-in and the database replaced.
const prisma = vi.hoisted(() => ({
  order: { findUnique: vi.fn(), update: vi.fn() },
  orderLine: { updateMany: vi.fn() },
  weekPrice: { findMany: vi.fn() },
  $transaction: vi.fn(),
}))
vi.mock('server-only', () => ({}))
vi.mock('next/cache', () => ({ refresh: vi.fn() }))
vi.mock('@/lib/core/auth', () => ({ requireOwner: vi.fn() }))
vi.mock('@/lib/core/db', () => ({ prisma }))

const { savePacking } = await import('./actions')

// Garlic ordered by the kilo; ampalaya ordered as 3 pieces, estimated 0.6 kg.
const order = {
  weekId: 'week-1',
  packedAt: null,
  lines: [
    { itemId: 'garlic', quantity: new Decimal('0.25'), orderedPieces: null, packedQuantity: null, item: { name: 'Garlic', unit: 'kg' } },
    { itemId: 'ampalaya', quantity: new Decimal('0.6'), orderedPieces: 3, packedQuantity: null, item: { name: 'Ampalaya', unit: 'kg' } },
  ],
}

beforeEach(() => {
  prisma.order.findUnique.mockResolvedValue(order)
  prisma.weekPrice.findMany.mockResolvedValue([
    { itemId: 'garlic', unitPrice: new Decimal('165.50') },
    { itemId: 'ampalaya', unitPrice: new Decimal('130.00') },
  ])
  prisma.$transaction.mockResolvedValue([])
})

afterEach(() => {
  vi.clearAllMocks()
})

describe('savePacking', () => {
  it('saves 0.65 kg as weighed and marks the order packed', async () => {
    expect(await savePacking('order-1', { quantities: { garlic: '0.65', ampalaya: '0.6' } }, true)).toEqual({ ok: true })
    expect(prisma.orderLine.updateMany.mock.calls.map(([call]) => [call.where.itemId, call.data.packedQuantity])).toEqual([
      ['garlic', '0.650'],
      // Packed at its estimate: nothing stored, so it keeps following the order.
      ['ampalaya', null],
    ])
    expect(prisma.order.update).toHaveBeenCalledOnce()
    expect(prisma.order.update.mock.calls[0][0].data.packedAt).toBeInstanceOf(Date)
  })

  it('stores the weighed kg of a line ordered by the piece', async () => {
    expect(await savePacking('order-1', { quantities: { garlic: '0.25', ampalaya: '0.615' } }, false)).toEqual({ ok: true })
    expect(prisma.orderLine.updateMany.mock.calls.map(([call]) => [call.where.itemId, call.data.packedQuantity])).toEqual([
      ['garlic', null],
      ['ampalaya', '0.615'],
    ])
    expect(prisma.order.update).not.toHaveBeenCalled()
  })

  it('rejects more than 3 decimals, and saves nothing', async () => {
    expect(await savePacking('order-1', { quantities: { garlic: '0.6501' } }, true)).toEqual({
      ok: false,
      error: 'Check the highlighted amounts.',
      problems: { garlic: 'Enter kilos with up to 3 decimals, like 0.65 or 1.125.' },
    })
    expect(prisma.$transaction).not.toHaveBeenCalled()
  })
})
