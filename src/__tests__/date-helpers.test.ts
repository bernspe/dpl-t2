import { describe, it, expect } from 'vitest'
import {
  isoDate,
  getWeekStart,
  weekNumber,
  isoDow,
  buildWeekDays,
  buildCalendarDays,
  WEEKDAY_LABELS,
} from '../composables/useDateHelpers'

// Fixed reference date: Wednesday 2025-04-09 (KW 15)
const WED = new Date('2025-04-09T12:00:00')
const WED_ISO = '2025-04-09'

describe('isoDate', () => {
  it('formats a Date as YYYY-MM-DD', () => {
    expect(isoDate(new Date('2025-01-01T00:00:00'))).toBe('2025-01-01')
    expect(isoDate(WED)).toBe(WED_ISO)
  })
})

describe('getWeekStart', () => {
  it('returns the Monday of the current week', () => {
    const mon = getWeekStart(WED)
    expect(isoDate(mon)).toBe('2025-04-07') // Mon Apr 7
  })

  it('returns the same Monday when given a Monday', () => {
    const mon = new Date('2025-04-07T08:00:00')
    expect(isoDate(getWeekStart(mon))).toBe('2025-04-07')
  })

  it('returns the Monday of the correct week for Sunday input', () => {
    const sun = new Date('2025-04-13T10:00:00')
    expect(isoDate(getWeekStart(sun))).toBe('2025-04-07')
  })

  it('offsets by the given number of weeks', () => {
    const nextMon = getWeekStart(WED, 1)
    expect(isoDate(nextMon)).toBe('2025-04-14')

    const prevMon = getWeekStart(WED, -1)
    expect(isoDate(prevMon)).toBe('2025-03-31')
  })
})

describe('weekNumber', () => {
  it('returns the correct ISO week number', () => {
    // 2025-04-07 is week 15
    expect(weekNumber(new Date('2025-04-07'))).toBe(15)
  })

  it('returns week 1 for early January', () => {
    expect(weekNumber(new Date('2025-01-01'))).toBe(1)
  })
})

describe('isoDow', () => {
  it('Monday returns 0', () => expect(isoDow('2025-04-07')).toBe(0))
  it('Tuesday returns 1', () => expect(isoDow('2025-04-08')).toBe(1))
  it('Wednesday returns 2', () => expect(isoDow('2025-04-09')).toBe(2))
  it('Saturday returns 5', () => expect(isoDow('2025-04-12')).toBe(5))
  it('Sunday returns 6', () => expect(isoDow('2025-04-13')).toBe(6))
})

describe('buildWeekDays', () => {
  const weekStart = new Date('2025-04-07') // Monday
  const days = buildWeekDays(weekStart, '2025-04-09') // today = Wednesday

  it('returns exactly 7 entries', () => {
    expect(days).toHaveLength(7)
  })

  it('first entry is Monday', () => {
    expect(days[0].iso).toBe('2025-04-07')
    expect(days[0].weekday).toBe('Mo')
  })

  it('last entry is Sunday', () => {
    expect(days[6].iso).toBe('2025-04-13')
    expect(days[6].weekday).toBe('So')
  })

  it('marks today correctly', () => {
    expect(days[2].isToday).toBe(true)  // Wednesday
    expect(days[0].isToday).toBe(false) // Monday
  })

  it('marks weekends correctly', () => {
    expect(days[5].isWeekend).toBe(true)  // Saturday
    expect(days[6].isWeekend).toBe(true)  // Sunday
    expect(days[4].isWeekend).toBe(false) // Friday
  })

  it('formats label as D.M.', () => {
    expect(days[0].label).toBe('7.4.')
  })
})

describe('buildCalendarDays', () => {
  // April 2025: starts on Tuesday → 1 padding day (Monday Mar 31)
  const monthStart = new Date('2025-04-01')
  const days = buildCalendarDays(monthStart, '2025-04-09')

  it('returns exactly 35 entries (5 weeks)', () => {
    expect(days).toHaveLength(35)
  })

  it('starts on the Monday before the 1st if month starts mid-week', () => {
    // April 2025 starts on Tuesday → grid starts Mon Mar 31
    expect(days[0].iso).toBe('2025-03-31')
  })

  it('contains April 1st', () => {
    expect(days.some(d => d.iso === '2025-04-01')).toBe(true)
  })

  it('marks today', () => {
    const today = days.find(d => d.iso === '2025-04-09')
    expect(today?.isToday).toBe(true)
  })

  it('marks weekends', () => {
    const sat = days.find(d => d.iso === '2025-04-05')
    expect(sat?.isWeekend).toBe(true)
  })

  it('each entry has a unique key', () => {
    const keys = days.map(d => d.key)
    expect(new Set(keys).size).toBe(35)
  })
})

describe('WEEKDAY_LABELS', () => {
  it('has 7 entries starting with Mo', () => {
    expect(WEEKDAY_LABELS).toHaveLength(7)
    expect(WEEKDAY_LABELS[0]).toBe('Mo')
    expect(WEEKDAY_LABELS[6]).toBe('So')
  })
})
