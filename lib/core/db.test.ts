import { TZDate } from '@date-fns/tz'
import { config } from 'dotenv'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '@/generated/prisma/client'
import { isOrderingOpen, MANILA, nextCutoff } from './time'

// Writes and reads a week's cutoff through the app's own client (lib/core/db.ts), against the
// local Postgres named in .env. Skipped when there is no database to connect to.
config({ quiet: true })
vi.mock('server-only', () => ({}))
const { prisma } = await import('./db')

/** An instant given as a Manila wall-clock time (month is 1-based). */
function manila(year: number, month: number, day: number, hour: number, minute = 0): Date {
  return new Date(new TZDate(year, month - 1, day, hour, minute, MANILA).getTime())
}

/** Thrown to roll back the test's transaction, so nothing is left in the database. */
class Rollback extends Error {}

describe.skipIf(!process.env.DATABASE_URL)('a week’s cutoff in Postgres', () => {
  afterAll(() => prisma.$disconnect())

  it('runs against a server on Manila time (UTC+8)', async () => {
    // The adapter sends timestamps as UTC wall-clock text with no offset, and Postgres reads
    // that text in the session's zone. A connection left on the server's own zone stores
    // Saturday 4:00 PM Manila as 8:00 AM. This guards against the tests below passing only
    // because the server happens to be on UTC.
    const unpinned = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) })
    try {
      const [server] = await unpinned.$queryRaw<{ offset: number }[]>`
        SELECT extract(timezone FROM now())::int AS "offset"`
      expect(server.offset).toBe(8 * 3600)
    } finally {
      await unpinned.$disconnect()
    }
  })

  it('pins the app’s sessions to UTC', async () => {
    const [session] = await prisma.$queryRaw<{ TimeZone: string }[]>`SHOW TimeZone`
    expect(session.TimeZone).toBe('UTC')
  })

  it('stores a week created Wednesday 9:00 PM Manila with Saturday 4:00 PM Manila as its cutoff', async () => {
    // Far in the future, so it never collides with a real week's cutoff (unique).
    const createdAt = manila(2099, 1, 7, 21, 0) // Wednesday
    let stored: { utc: string; manila: string } | undefined
    let read: { cutoffAt: Date } | undefined

    await expect(
      prisma.$transaction(async (tx) => {
        const week = await tx.week.create({ data: { cutoffAt: nextCutoff(createdAt) }, select: { id: true } })
        // Formatted by Postgres itself: what is stored, whatever the adapter reads back.
        ;[stored] = await tx.$queryRaw<{ utc: string; manila: string }[]>`
          SELECT to_char("cutoffAt" AT TIME ZONE 'UTC', 'Dy YYYY-MM-DD HH24:MI') AS utc,
                 to_char("cutoffAt" AT TIME ZONE 'Asia/Manila', 'Dy YYYY-MM-DD HH24:MI') AS manila
          FROM "Week" WHERE id = ${week.id}`
        read = await tx.week.findUniqueOrThrow({ where: { id: week.id }, select: { cutoffAt: true } })
        throw new Rollback()
      }),
    ).rejects.toBeInstanceOf(Rollback)

    expect(stored).toEqual({ utc: 'Sat 2099-01-10 08:00', manila: 'Sat 2099-01-10 16:00' })
    expect(read?.cutoffAt).toEqual(new Date('2099-01-10T08:00:00.000Z'))

    // Ordering closes at exactly that instant, as read back from the database.
    expect(isOrderingOpen(read!, manila(2099, 1, 10, 15, 59))).toBe(true)
    expect(isOrderingOpen(read!, manila(2099, 1, 10, 16, 0))).toBe(false)
  })
})
