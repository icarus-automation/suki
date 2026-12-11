import { TZDate } from '@date-fns/tz'
import { describe, expect, it } from 'vitest'
import {
  formatCountdown,
  formatManila,
  formatWeekRange,
  formatWeekStart,
  isOrderingOpen,
  MANILA,
  nextCutoff,
} from './time'

/** An instant given as a Manila wall-clock time (month is 1-based). */
function manila(year: number, month: number, day: number, hour: number, minute = 0): Date {
  return new Date(new TZDate(year, month - 1, day, hour, minute, MANILA).getTime())
}

// Week of Thu Dec 10 – Tue Dec 15, 2026. Orders close Sat Dec 12, 4:00 PM Manila = 08:00 UTC.
const week = { cutoffAt: new Date('2026-12-12T08:00:00.000Z') }

describe('time helpers', () => {
  it('run under a process time zone other than Manila', () => {
    // vitest.config.mts sets TZ; this guards against the tests passing only by accident.
    expect(new Date(2026, 11, 12).getTimezoneOffset()).not.toBe(-480)
  })
})

describe('isOrderingOpen', () => {
  it('is open at Saturday 3:59 PM Manila', () => {
    expect(isOrderingOpen(week, manila(2026, 12, 12, 15, 59))).toBe(true)
  })

  it('is closed at Saturday 4:00 PM Manila', () => {
    expect(isOrderingOpen(week, manila(2026, 12, 12, 16, 0))).toBe(false)
  })

  it('is closed after the cutoff', () => {
    expect(isOrderingOpen(week, manila(2026, 12, 14, 9, 0))).toBe(false)
  })
})

describe('nextCutoff', () => {
  it('is the coming Saturday 4:00 PM Manila, stored as 08:00 UTC', () => {
    expect(nextCutoff(manila(2026, 12, 10, 9, 0))).toEqual(week.cutoffAt)
  })

  it('is that Saturday 4:00 PM for a week created Wednesday 9:00 PM Manila', () => {
    // Wednesday 21:00 Manila is 13:00 UTC, the same calendar day in both zones.
    expect(nextCutoff(manila(2026, 12, 9, 21, 0))).toEqual(week.cutoffAt)
  })

  it('uses the Manila calendar day, not the UTC one', () => {
    // Saturday 7:00 AM Manila is still Friday 23:00 in UTC.
    expect(nextCutoff(manila(2026, 12, 12, 7, 0))).toEqual(week.cutoffAt)
  })

  it('is the same Saturday before 4:00 PM', () => {
    expect(nextCutoff(manila(2026, 12, 12, 15, 59))).toEqual(week.cutoffAt)
  })

  it('moves to next Saturday once the cutoff is reached', () => {
    expect(nextCutoff(manila(2026, 12, 12, 16, 0))).toEqual(new Date('2026-12-19T08:00:00.000Z'))
  })

  it('crosses month and year boundaries', () => {
    expect(nextCutoff(manila(2026, 12, 31, 12, 0))).toEqual(new Date('2027-01-02T08:00:00.000Z'))
  })
})

describe('formatting in Manila time', () => {
  it('formats the cutoff in Manila time', () => {
    expect(formatManila(week.cutoffAt)).toBe('Sat, Dec 12, 4:00 PM')
  })

  it('labels the Thursday-to-Tuesday cycle', () => {
    expect(formatWeekRange(week.cutoffAt)).toBe('Dec 10 – Dec 15')
  })

  it('names the week by its Thursday', () => {
    expect(formatWeekStart(week.cutoffAt)).toBe('Dec 10')
    // Across the year end: the week that closes Sat, Jan 2 started Thu, Dec 31.
    expect(formatWeekStart(new Date('2027-01-02T08:00:00.000Z'))).toBe('Dec 31')
  })
})

describe('formatCountdown', () => {
  const cutoff = week.cutoffAt.getTime()

  it('shows days, then hours, minutes and seconds', () => {
    expect(formatCountdown(cutoff - manila(2026, 12, 10, 9, 0).getTime())).toBe('2d 07:00:00')
  })

  it('drops the days under a day', () => {
    expect(formatCountdown(cutoff - manila(2026, 12, 12, 15, 59).getTime())).toBe('00:01:00')
  })

  it('counts a part second as a whole one, so it is not zero before the cutoff', () => {
    expect(formatCountdown(1)).toBe('00:00:01')
    expect(formatCountdown(1000)).toBe('00:00:01')
  })

  it('reaches zero at the cutoff and stays there', () => {
    expect(formatCountdown(0)).toBe('00:00:00')
    expect(formatCountdown(-5000)).toBe('00:00:00')
  })
})
