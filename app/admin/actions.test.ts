import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// The owner's suki and order actions, run as the server runs them, with sign-in and the database replaced.
const { prisma, requireOwner } = vi.hoisted(() => ({
  prisma: {
    suki: { findUnique: vi.fn(), updateMany: vi.fn() },
    week: { findUnique: vi.fn() },
    order: { upsert: vi.fn(), deleteMany: vi.fn(), findUnique: vi.fn() },
  },
  requireOwner: vi.fn(),
}))
vi.mock('server-only', () => ({}))
vi.mock('next/cache', () => ({ refresh: vi.fn() }))
vi.mock('@/lib/core/auth', () => ({ requireOwner }))
vi.mock('@/lib/core/db', () => ({ prisma }))

const { archiveSuki, reactivateSuki, saveOwnerOrder } = await import('./actions')

const week = {
  id: 'week-1',
  cutoffAt: new Date('2026-12-12T08:00:00.000Z'),
  prices: [{ itemId: 'carrots', item: { unit: 'kg' } }],
}

const order = { weekId: 'week-1', quantities: { carrots: '1' }, note: '' }

beforeEach(() => {
  requireOwner.mockResolvedValue('owner')
  prisma.suki.updateMany.mockResolvedValue({ count: 1 })
  prisma.week.findUnique.mockResolvedValue(week)
  prisma.order.upsert.mockResolvedValue({})
  prisma.order.findUnique.mockResolvedValue(null)
})

afterEach(() => {
  vi.clearAllMocks()
})

describe('archiveSuki and reactivateSuki', () => {
  it('archives a suki by turning off their active flag, and nothing else', async () => {
    expect(await archiveSuki('suki-1')).toEqual({ ok: true })
    expect(requireOwner).toHaveBeenCalledOnce()
    expect(prisma.suki.updateMany).toHaveBeenCalledWith({ where: { id: 'suki-1' }, data: { active: false } })
  })

  it('reactivates a suki, keeping the same order link', async () => {
    expect(await reactivateSuki('suki-1')).toEqual({ ok: true })
    expect(prisma.suki.updateMany).toHaveBeenCalledWith({ where: { id: 'suki-1' }, data: { active: true } })
  })

  it('says so when the suki no longer exists', async () => {
    prisma.suki.updateMany.mockResolvedValue({ count: 0 })

    expect(await archiveSuki('gone')).toEqual({ ok: false, error: 'This suki no longer exists.' })
  })
})

describe('saveOwnerOrder', () => {
  it('adds an order for an active suki', async () => {
    prisma.suki.findUnique.mockResolvedValue({ id: 'suki-1', name: 'Lauren Tan', active: true, orders: [] })

    expect(await saveOwnerOrder('suki-1', order)).toEqual({ ok: true, removed: false })
    expect(prisma.order.upsert).toHaveBeenCalledOnce()
  })

  it('gives an archived suki no new order', async () => {
    prisma.suki.findUnique.mockResolvedValue({ id: 'suki-1', name: 'Lauren Tan', active: false, orders: [] })

    expect(await saveOwnerOrder('suki-1', order)).toEqual({
      ok: false,
      error: 'Lauren Tan is archived. Reactivate them on the Suki page to add an order.',
    })
    expect(prisma.order.upsert).not.toHaveBeenCalled()
  })

  it('still changes the order an archived suki already has that week', async () => {
    prisma.suki.findUnique.mockResolvedValue({
      id: 'suki-1',
      name: 'Lauren Tan',
      active: false,
      orders: [{ id: 'order-1' }],
    })
    prisma.order.findUnique.mockResolvedValue({ packedAt: null, lines: [] })

    expect(await saveOwnerOrder('suki-1', order)).toEqual({ ok: true, removed: false })
    expect(prisma.order.upsert).toHaveBeenCalledOnce()
  })
})
