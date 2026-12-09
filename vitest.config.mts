import { defineConfig } from 'vitest/config'

export default defineConfig({
  // The "@/..." imports, from tsconfig.json.
  resolve: { tsconfigPaths: true },
  test: {
    // Not Manila on purpose: the time helpers must not depend on the server's TZ.
    env: { TZ: 'America/New_York' },
  },
})
