import 'server-only'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '@/generated/prisma/client'

// One client per server process, reused across hot reloads in dev. Each
// serverless instance opens at most `max` connections, which keeps a burst of
// instances from exhausting the database's connection limit.
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient }

function createPrismaClient() {
  const adapter = new PrismaPg({
    connectionString: process.env.DATABASE_URL,
    max: 5,
    idleTimeoutMillis: 10_000,
    // The adapter reads timestamptz values as if they were UTC, whatever offset
    // Postgres sends. Pin the session to UTC so reads are correct even when the
    // server's own time zone is not (a local install in Manila, for example).
    options: '-c TimeZone=UTC',
  })
  return new PrismaClient({ adapter })
}

export const prisma = (globalForPrisma.prisma ??= createPrismaClient())
