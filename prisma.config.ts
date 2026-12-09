import 'dotenv/config'
import { defineConfig } from 'prisma/config'

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    // `pnpm db:seed`: replaces all data with the demo (prisma/seed.ts). The react-server
    // condition lets it load the app's server-only modules (lib/core/db.ts and the token helpers).
    seed: 'tsx --conditions=react-server prisma/seed.ts',
  },
  datasource: {
    url: process.env.DATABASE_URL,
  },
})
