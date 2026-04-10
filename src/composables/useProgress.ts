import { computed } from 'vue'
import { isoDate } from './useDateHelpers'
import type { ComputedRef } from 'vue'
import { usePlannerStore } from '../planner.store'
import { isoDow } from './useDateHelpers'
import type { ProgressResult } from '../planner.types'

/**
 * Calculates filling progress for an arbitrary list of ISO date strings.
 * Each day × shift slot counts as `personsRequired` required slots.
 * Filled = actual persons assigned (capped at required to avoid > 100 %).
 */
export function useProgress(isodays: ComputedRef<string[]>): ComputedRef<ProgressResult> {
  const planner = usePlannerStore()

  return computed<ProgressResult>(() => {
    let required      = 0
    let filled        = 0
    let requiredHours = 0
    let scheduledHours = 0

    for (const iso of isodays.value) {
      const dow = isoDow(iso) as 0|1|2|3|4|5|6

      for (const shift of planner.shifts) {
        const cfg = shift.weekConfig[dow]
        if (!cfg.enabled) continue

        const need    = cfg.personsRequired
        const actual  = Math.min(planner.getCell(iso, shift.id).length, need)
        const hours   = cfg.durationHours

        required       += need
        filled         += actual
        requiredHours  += need   * hours
        scheduledHours += actual * hours
      }
    }

    const ratio = required > 0 ? filled / required : 0
    return {
      required,
      filled,
      ratio:          isFinite(ratio) ? ratio : 0,
      requiredHours,
      scheduledHours,
    }
  })
}

/** Progress for the 7 days of a given week (by Monday date) */
export function useWeekProgress(weekStart: ComputedRef<Date>) {
  const isodays = computed(() =>
    Array.from({ length: 7 }, (_, i) => {
      const d = new Date(weekStart.value)
      d.setDate(d.getDate() + i)
      return isoDate(d)
    })
  )
  return useProgress(isodays)
}

/** Progress for all days in the currently displayed calendar month */
export function useMonthProgress(monthStart: ComputedRef<Date>) {
  const isodays = computed(() => {
    const start = new Date(monthStart.value)
    const month = start.getMonth()
    const days: string[] = []
    const d = new Date(start)
    while (d.getMonth() === month) {
      days.push(isoDate(d))
      d.setDate(d.getDate() + 1)
    }
    return days
  })
  return useProgress(isodays)
}
