import { computed } from 'vue'
import { usePlannerStore } from '../planner.store.ts'
import type { Person } from '../planner.types.ts'

type CellModel = ReturnType<typeof buildCellModel>

function buildCellModel(dayIso: string, shiftId: string) {
  const planner = usePlannerStore()
  return computed<Person[]>({
    get: () => planner.getCell(dayIso, shiftId),
    set: (val) => planner.setCell(dayIso, shiftId, val),
  })
}

// Module-level cache — survives re-renders, keyed by "dayIso__shiftId"
const cache: Record<string, CellModel> = {}

export function useCellModel(dayIso: string, shiftId: string): CellModel {
  const key = `${dayIso}__${shiftId}`
  if (!cache[key]) cache[key] = buildCellModel(dayIso, shiftId)
  return cache[key]
}

/** Shared SortableJS options for all VueDraggable instances.
 *
 *  forceFallback / fallbackOnBody: bypass native HTML5 DnD which breaks with
 *  position:sticky and overflow:auto containers.
 */
export const DRAG_OPTS = {
  forceFallback:     true,
  fallbackOnBody:    true,
  scroll:            true,
  scrollSensitivity: 60,
  scrollSpeed:       12,
  animation:         150,
} as const
