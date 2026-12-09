// The demo seed deletes every row of app data, so it only ever runs against a database on this
// machine. Kept apart from the seed so it can be tested without one.

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1'])

/**
 * Why the seed must not run against `databaseUrl`, or null when it points to localhost or
 * 127.0.0.1. A `host` in the query string counts too: the Postgres driver connects there
 * instead of the host before the path.
 */
export function seedTargetProblem(databaseUrl: string | undefined): string | null {
  const refuse = (reason: string) =>
    `Not seeding: ${reason} The seed deletes all app data, so it only runs against a database on localhost or 127.0.0.1.`

  if (!databaseUrl) return refuse('DATABASE_URL is not set.')
  let url: URL
  try {
    url = new URL(databaseUrl)
  } catch {
    return refuse('DATABASE_URL is not a valid connection URL.')
  }

  const hosts = [url.hostname, ...url.searchParams.getAll('host')]
  const remote = hosts.find((host) => !LOCAL_HOSTS.has(host))
  if (remote === undefined) return null
  return refuse(remote === '' ? 'DATABASE_URL names no host.' : `DATABASE_URL points to ${remote}.`)
}
