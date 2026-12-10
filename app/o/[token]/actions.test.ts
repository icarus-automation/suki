import { TZDate } from '@date-fns/tz'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MANILA } from '@/lib/core/time'

// The suki's save action, run as the server runs it, with the database replaced.
const prisma = vi.hoisted(() => ({
  suki: { findUnique: vi.fn() },
  week: { findFirst: vi.fn() },
  order: { upsert: vi.fn(), deleteMany: vi.fn(), findUnique: vi.fn() },
}))
vi.mock('server-only', () => ({}))
vi.mock('next/cache', () => ({ refresh: vi.fn() }))
vi.mock('@/lib/core/db', () => ({ prisma }))

const { saveSukiOrder } = await import('./actions')

/** An instant given as a Manila wall-clock time (month is 1-based). */
function manila(year: number, month: number, day: number, hour: number, minute = 0): Date {
  return new Date(new TZDate(year, month - 1, day, hour, minute, MANILA).getTime())
}

const TOKEN = '0123456789abcdef0123456789abcdef'

// Orders close Sat Dec 12, 2026, 4:00 PM Manila = 08:00 UTC.
const week = {
  id: 'week-1',
  cutoffAt: new Date('2026-12-12T08:00:00.000Z'),
  prices: [
    { itemId: 'carrots', item: { unit: 'kg', gramsPerPiece: 110 } },
    { itemId: 'cabbage', item: { unit: 'piece', gramsPerPiece: null } },
  ],
}

const order = { weekId: 'week-1', quantities: { carrots: '0.25', cabbage: '2' }, note: ' Ripe ones please ' }

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  prisma.suki.findUnique.mockResolvedValue({ id: 'suki-1', active: true })
  prisma.week.findFirst.mockResolvedValue(week)
  prisma.order.upsert.mockResolvedValue({})
  prisma.order.deleteMany.mockResolvedValue({ count: 1 })
  prisma.order.findUnique.mockResolvedValue(null)
})

afterEach(() => {
  vi.useRealTimers()
  vi.clearAllMocks()
})

describe('saveSukiOrder', () => {
  it('saves the order at Saturday 3:59 PM Manila', async () => {
    vi.setSystemTime(manila(2026, 12, 12, 15, 59))

    expect(await saveSukiOrder(TOKEN, order)).toEqual({ ok: true, removed: false })
    expect(prisma.suki.findUnique).toHaveBeenCalledWith({ where: { token: TOKEN }, select: { id: true, active: true } })
    expect(prisma.order.upsert).toHaveBeenCalledOnce()
    const { where, create, update } = prisma.order.upsert.mock.calls[0][0]
    // One order per suki per week: a second save updates the same one.
    expect(where).toEqual({ weekId_sukiId: { weekId: 'week-1', sukiId: 'suki-1' } })
    // Quantities are sent as decimal strings, never floats.
    const lines = [
      { itemId: 'carrots', quantity: '0.250', orderedPieces: null, packedQuantity: null },
      { itemId: 'cabbage', quantity: '2.000', orderedPieces: null, packedQuantity: null },
    ]
    expect(create).toEqual({
      weekId: 'week-1',
      sukiId: 'suki-1',
      note: 'Ripe ones please',
      pahabol: false,
      lines: { create: lines },
    })
    expect(update).toEqual({ note: 'Ripe ones please', lines: { deleteMany: {}, create: lines } })
  })

  it('is rejected at Saturday 4:00 PM Manila, and nothing is written', async () => {
    vi.setSystemTime(manila(2026, 12, 12, 16, 0))

    expect(await saveSukiOrder(TOKEN, order)).toEqual({
      ok: false,
      error: 'Orders closed Sat, Dec 12, 4:00 PM (Manila time).',
    })
    expect(prisma.order.upsert).not.toHaveBeenCalled()
    expect(prisma.order.deleteMany).not.toHaveBeenCalled()
  })

  it('cannot cancel the order after the cutoff either', async () => {
    vi.setSystemTime(manila(2026, 12, 13, 9, 0))

    const result = await saveSukiOrder(TOKEN, { ...order, quantities: { carrots: '0', cabbage: '0' } })
    expect(result.ok).toBe(false)
    expect(prisma.order.deleteMany).not.toHaveBeenCalled()
  })

  it('rejects 0.3 kg and 1.5 pieces, even if the form let them through', async () => {
    vi.setSystemTime(manila(2026, 12, 10, 9, 0))

    expect(await saveSukiOrder(TOKEN, { ...order, quantities: { carrots: '0.3', cabbage: '1.5' } })).toEqual({
      ok: false,
      error: 'Check the highlighted amounts.',
      problems: {
        carrots: 'Order kilos in steps of 0.25, like 0.5 or 1.75.',
        cabbage: 'Order whole pieces.',
      },
    })
    expect(prisma.order.upsert).not.toHaveBeenCalled()
  })

  it('saves carrots ordered by the piece as their estimated kg', async () => {
    vi.setSystemTime(manila(2026, 12, 10, 9, 0))

    const byPiece = { ...order, quantities: { carrots: '10', cabbage: '' }, byPiece: ['carrots'] }
    expect(await saveSukiOrder(TOKEN, byPiece)).toEqual({ ok: true, removed: false })
    expect(prisma.order.upsert.mock.calls[0][0].create.lines).toEqual({
      create: [{ itemId: 'carrots', quantity: '1.100', orderedPieces: 10, packedQuantity: null }],
    })
  })

  it('removes the order when everything is zero before the cutoff', async () => {
    vi.setSystemTime(manila(2026, 12, 10, 9, 0))

    expect(await saveSukiOrder(TOKEN, { ...order, quantities: { carrots: '0', cabbage: '' } })).toEqual({
      ok: true,
      removed: true,
    })
    expect(prisma.order.deleteMany).toHaveBeenCalledWith({
      where: { weekId: 'week-1', sukiId: 'suki-1', packedAt: null },
    })
  })

  it('cannot change an order the owner has already packed, even before the cutoff', async () => {
    vi.setSystemTime(manila(2026, 12, 10, 9, 0))
    prisma.order.findUnique.mockResolvedValue({ packedAt: manila(2026, 12, 10, 8, 0), lines: [] })

    expect(await saveSukiOrder(TOKEN, order)).toEqual({
      ok: false,
      error: 'Your order is already packed. Message us if you need to change it.',
    })
    expect(prisma.order.upsert).not.toHaveBeenCalled()
  })

  it('turns away a link that does not exist without saving', async () => {
    vi.setSystemTime(manila(2026, 12, 10, 9, 0))
    prisma.suki.findUnique.mockResolvedValue(null)

    expect((await saveSukiOrder(TOKEN, order)).ok).toBe(false)
    expect(prisma.order.upsert).not.toHaveBeenCalled()
  })

  it('turns away an archived suki before the cutoff, and nothing is written', async () => {
    vi.setSystemTime(manila(2026, 12, 10, 9, 0))
    prisma.suki.findUnique.mockResolvedValue({ id: 'suki-1', active: false })

    expect(await saveSukiOrder(TOKEN, order)).toEqual({ ok: false, error: 'This link is no longer active.' })
    // Not a new order, a change, or a cancellation.
    expect(await saveSukiOrder(TOKEN, { ...order, quantities: { carrots: '0', cabbage: '' } })).toEqual({
      ok: false,
      error: 'This link is no longer active.',
    })
    expect(prisma.order.upsert).not.toHaveBeenCalled()
    expect(prisma.order.deleteMany).not.toHaveBeenCalled()
  })

  it('turns away a malformed token without looking it up', async () => {
    vi.setSystemTime(manila(2026, 12, 10, 9, 0))

    expect((await saveSukiOrder('not-a-token', order)).ok).toBe(false)
    expect(prisma.suki.findUnique).not.toHaveBeenCalled()
  })

  it('only saves into the current week', async () => {
    vi.setSystemTime(manila(2026, 12, 10, 9, 0))

    expect((await saveSukiOrder(TOKEN, { ...order, weekId: 'an-older-week' })).ok).toBe(false)
    expect(prisma.order.upsert).not.toHaveBeenCalled()
  })
})
