import { describe, expect, it } from 'vitest'
import { assertRequiredEnv, missingEnv, REQUIRED_ENV } from './env'

// A complete environment, with values that would be easy to spot in a message.
const complete = Object.fromEntries(REQUIRED_ENV.map((name) => [name, `secret-value-of-${name}`]))

describe('missingEnv', () => {
  it('finds nothing missing when every variable is set', () => {
    expect(missingEnv(complete)).toEqual([])
  })

  it('lists every variable of an empty environment', () => {
    expect(missingEnv({})).toEqual([...REQUIRED_ENV])
  })

  it('counts an empty or blank value as missing', () => {
    expect(missingEnv({ ...complete, R2_BUCKET: '', CLERK_SECRET_KEY: '  ' })).toEqual([
      'CLERK_SECRET_KEY',
      'R2_BUCKET',
    ])
  })
})

describe('assertRequiredEnv', () => {
  it('passes when every variable is set', () => {
    expect(() => assertRequiredEnv(complete)).not.toThrow()
  })

  it('names the missing variable and shows no value', () => {
    let message = ''
    try {
      assertRequiredEnv({ ...complete, CLERK_SECRET_KEY: undefined })
    } catch (error) {
      message = (error as Error).message
    }
    expect(message).toContain('Missing required environment variable: CLERK_SECRET_KEY.')
    expect(message).not.toContain('secret-value-of')
  })

  it('names every missing variable at once', () => {
    expect(() => assertRequiredEnv({ ...complete, DATABASE_URL: undefined, R2_BUCKET: undefined })).toThrow(
      'Missing required environment variables: DATABASE_URL, R2_BUCKET.',
    )
  })
})
