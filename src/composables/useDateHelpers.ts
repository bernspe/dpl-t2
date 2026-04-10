import type { DayEntry, CalendarDay } from '../planner.types.ts'

export const WEEKDAY_LABELS = ['Mo','Di','Mi','Do','Fr','Sa','So'] as const
export const MONTH_NAMES = [
  'Januar','Februar','März','April','Mai','Juni',
  'Juli','August','September','Oktober','November','Dezember',
] as const

export function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10)
}

/** Monday of the week that contains `from`, shifted by `offsetWeeks` */
export function getWeekStart(from: Date, offsetWeeks = 0): Date {
  const d   = new Date(from)
  const day = d.getDay() || 7
  d.setDate(d.getDate() - day + 1 + offsetWeeks * 7)
  d.setHours(0, 0, 0, 0)
  return d
}

export function weekNumber(d: Date): number {
  const jan1 = new Date(d.getFullYear(), 0, 1)
  return Math.ceil(((d.getTime() - jan1.getTime()) / 86400000 + jan1.getDay() + 1) / 7)
}

/** ISO weekday index 0=Mon … 6=Sun from an ISO date string */
export function isoDow(iso: string): number {
  return (new Date(iso + 'T00:00:00').getDay() + 6) % 7
}

export function buildWeekDays(weekStart: Date, todayIso: string): DayEntry[] {
  return Array.from({ length: 7 }, (_, i) => {
    const d   = new Date(weekStart)
    d.setDate(d.getDate() + i)
    const iso = isoDate(d)
    return {
      iso,
      weekday:   WEEKDAY_LABELS[i],
      label:     `${d.getDate()}.${d.getMonth() + 1}.`,
      isToday:   iso === todayIso,
      isWeekend: i >= 5,
    }
  })
}

export function buildCalendarDays(
  monthStart: Date,
  todayIso: string,
): CalendarDay[] {
  const pad      = (monthStart.getDay() || 7) - 1
  const calStart = new Date(monthStart)
  calStart.setDate(calStart.getDate() - pad)

  return Array.from({ length: 35 }, (_, i) => {
    const d   = new Date(calStart)
    d.setDate(d.getDate() + i)
    const iso  = isoDate(d)
    const dow  = (d.getDay() || 7) - 1
    const inMonth = d.getMonth() === monthStart.getMonth()
    return {
      iso, key: iso,
      dayNum:       d.getDate(),
      isToday:      iso === todayIso,
      isWeekend:    dow >= 5,
      inCurrentWeek: inMonth,
    }
  })
}
