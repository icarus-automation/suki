import { TZDate } from '@date-fns/tz'
import { describe, expect, it } from 'vitest'
import { countdownTarget, cycleDates, cycleIndex, nextDay, SCHEDULE, stageAt } from './schedule'
import { formatManila, MANILA } from '../core/time'

/** An instant given as a Manila wall-clock time (month is 1-based). */
function manila(year: number, month: number, day: number, hour: number, minute = 0): Date {
  return new Date(new TZDate(year, month - 1, day, hour, minute, MANILA).getTime())
}

// The cycle of Thu Dec 10 – Wed Dec 16, 2026. Orders close Sat Dec 12, 4:00 PM Manila = 08:00 UTC.
const week = { cutoffAt: new Date('2026-12-12T08:00:00.000Z') }

describe('SCHEDULE', () => {
  it('runs Thursday to Wednesday', () => {
    expect(SCHEDULE.map((d) => d.day)).toEqual([
      'Thursday',
      'Friday',
      'Saturday',
      'Sunday',
      'Monday',
      'Tuesday',
      'Wednesday',
    ])
  })
})

describe('stageAt', () => {
  it('is Rest day at Wednesday 23:59 Manila', () => {
    expect(stageAt(manila(2026, 12, 9, 23, 59)).stage).toBe('Rest day')
  })

  it('is Availability check at Thursday 00:00 Manila', () => {
    expect(stageAt(manila(2026, 12, 10, 0, 0)).stage).toBe('Availability check')
  })

  it('is Cutoff day at Saturday 15:59 and 16:00 Manila', () => {
    expect(stageAt(manila(2026, 12, 12, 15, 59)).stage).toBe('Cutoff day')
    expect(stageAt(manila(2026, 12, 12, 16, 0)).stage).toBe('Cutoff day')
  })

  it('is Billing day on Tuesday', () => {
    expect(stageAt(manila(2026, 12, 15, 0, 0)).stage).toBe('Billing day')
    expect(stageAt(manila(2026, 12, 15, 12, 0)).stage).toBe('Billing day')
    expect(stageAt(manila(2026, 12, 15, 23, 59)).stage).toBe('Billing day')
  })

  it('uses the Manila calendar day, not the UTC one', () => {
    // Thursday 4:00 AM Manila is still Wednesday 20:00 in UTC.
    const now = new Date('2026-12-09T20:00:00.000Z')
    expect(now.getUTCDay()).toBe(3)
    expect(stageAt(now).stage).toBe('Availability check')
  })
})

describe('nextDay', () => {
  it('is the following day of the cycle', () => {
    expect(nextDay(cycleIndex(manila(2026, 12, 12, 9)))).toMatchObject({ day: 'Sunday', stage: 'Packing day' })
  })

  it('wraps from Wednesday to the next cycle’s Thursday', () => {
    expect(nextDay(cycleIndex(manila(2026, 12, 16, 9)))).toMatchObject({
      day: 'Thursday',
      stage: 'Availability check',
    })
  })
})

describe('cycleDates', () => {
  const labels = (now: Date) => cycleDates(now).map((d) => formatManila(d, 'EEE MMM d'))
  const cycle = ['Thu Dec 10', 'Fri Dec 11', 'Sat Dec 12', 'Sun Dec 13', 'Mon Dec 14', 'Tue Dec 15', 'Wed Dec 16']

  it('is the seven Manila days from Thursday to Wednesday', () => {
    expect(labels(manila(2026, 12, 10, 0, 0))).toEqual(cycle)
    expect(labels(manila(2026, 12, 16, 23, 59))).toEqual(cycle)
  })

  it('starts a new cycle on Thursday in Manila while it is still Wednesday in UTC', () => {
    expect(labels(new Date('2026-12-16T20:00:00.000Z'))[0]).toBe('Thu Dec 17')
  })
})

describe('countdownTarget', () => {
  it('is the cutoff while the current week takes orders', () => {
    expect(countdownTarget(week, manila(2026, 12, 12, 15, 59))).toEqual(week.cutoffAt)
  })

  it('is null once the cutoff is reached', () => {
    expect(countdownTarget(week, manila(2026, 12, 12, 16, 0))).toBeNull()
    expect(countdownTarget(week, manila(2026, 12, 14, 9, 0))).toBeNull()
  })

  it('is null with no week', () => {
    expect(countdownTarget(null, manila(2026, 12, 12, 9, 0))).toBeNull()
  })
})
