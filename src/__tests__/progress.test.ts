import { describe, it, expect, beforeEach } from 'vitest'
import { computed } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryAdapter } from '../planner.adapter'
import { usePlannerStore } from '../planner.store'
import { makeDefaultWeekConfig } from '../planner.types'
import { withSetup } from './setup'
import { useProgress, useWeekProgress } from '../composables/useProgress'
import type { Shift, Person, AssignmentRow } from '../planner.types'

// ── Fixtures ──────────────────────────────────────────────────────────────────
// Use a fixed upcoming Monday so results don't depend on the day tests run.
// 2026-04-13 is a Monday (verified: April 11, 2026 is Saturday → +2 = Monday).
const MONDAY = '2026-04-13'

function makeShift(id: string, personsRequired: number, durationHours: number): Shift {
  const wc = makeDefaultWeekConfig()
  for (let d = 0; d <= 6; d++) {
    wc[d as 0].personsRequired = personsRequired
    wc[d as 0].durationHours   = durationHours
    wc[d as 0].enabled         = true
  }
  return { id, name: id, color: '#000', weekConfig: wc }
}

const SHIFT_A = makeShift('sA', 2, 8)  // needs 2 persons × 8h every day
const PERSONS: Person[] = [
  { id: 'p1', name: 'Anna',  color: '#aaa' },
  { id: 'p2', name: 'Jonas', color: '#bbb' },
]

// ── Setup helper ──────────────────────────────────────────────────────────────

async function initStore(assignments: AssignmentRow[]) {
  const adapter = createMemoryAdapter({ shifts: [SHIFT_A], persons: PERSONS, assignments })
  const store = usePlannerStore()
  store.setAdapter(adapter)
  await store.init()
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('useProgress', () => {
  beforeEach(() => {
    // Each test gets a fresh Pinia; withSetup reuses it via getActivePinia()
    setActivePinia(createPinia())
  })

  it('returns ratio 0 when no assignments exist', async () => {
    await initStore([])

    const { result, unmount } = withSetup(() =>
      useProgress(computed(() => [MONDAY]))
    )

    expect(result.value.ratio).toBe(0)
    expect(result.value.required).toBe(2)  // SHIFT_A: 2 required on Monday
    expect(result.value.filled).toBe(0)
    unmount()
  })

  it('returns ratio 0.5 when half the slots are filled', async () => {
    await initStore([
      { id: 'a1', dayIso: MONDAY, shiftId: 'sA', personId: 'p1' },
      // p2 not assigned → 1 of 2 required
    ])

    const { result, unmount } = withSetup(() =>
      useProgress(computed(() => [MONDAY]))
    )

    expect(result.value.ratio).toBeCloseTo(0.5)
    expect(result.value.filled).toBe(1)
    unmount()
  })

  it('returns ratio 1.0 when fully staffed', async () => {
    await initStore([
      { id: 'a1', dayIso: MONDAY, shiftId: 'sA', personId: 'p1' },
      { id: 'a2', dayIso: MONDAY, shiftId: 'sA', personId: 'p2' },
    ])

    const { result, unmount } = withSetup(() =>
      useProgress(computed(() => [MONDAY]))
    )

    expect(result.value.ratio).toBe(1)
    unmount()
  })

  it('caps filled at required even if over-staffed', async () => {
    // 3rd person assigned, shift only needs 2 → filled capped at 2
    await initStore([
      { id: 'a1', dayIso: MONDAY, shiftId: 'sA', personId: 'p1' },
      { id: 'a2', dayIso: MONDAY, shiftId: 'sA', personId: 'p2' },
      { id: 'a3', dayIso: MONDAY, shiftId: 'sA', personId: 'p3' },
    ])

    const { result, unmount } = withSetup(() =>
      useProgress(computed(() => [MONDAY]))
    )

    expect(result.value.ratio).toBe(1)
    expect(result.value.filled).toBe(2)   // capped, not 3
    unmount()
  })

  it('calculates scheduledHours correctly', async () => {
    await initStore([
      { id: 'a1', dayIso: MONDAY, shiftId: 'sA', personId: 'p1' },
    ])

    const { result, unmount } = withSetup(() =>
      useProgress(computed(() => [MONDAY]))
    )

    // 1 person × 8h = 8h scheduled; 2 required × 8h = 16h required
    expect(result.value.scheduledHours).toBe(8)
    expect(result.value.requiredHours).toBe(16)
    unmount()
  })

  it('sums across multiple days', async () => {
    const TUE = '2026-04-14'
    await initStore([
      { id: 'a1', dayIso: MONDAY, shiftId: 'sA', personId: 'p1' },
      { id: 'a2', dayIso: MONDAY, shiftId: 'sA', personId: 'p2' },
      { id: 'a3', dayIso: TUE,    shiftId: 'sA', personId: 'p1' },
    ])

    const { result, unmount } = withSetup(() =>
      useProgress(computed(() => [MONDAY, TUE]))
    )

    // Monday: 2/2, Tuesday: 1/2 → total 3 filled / 4 required
    expect(result.value.required).toBe(4)
    expect(result.value.filled).toBe(3)
    expect(result.value.ratio).toBeCloseTo(0.75)
    unmount()
  })

  it('skips disabled shift days', async () => {
    const shiftDisabledMon = makeShift('sB', 2, 6)
    shiftDisabledMon.weekConfig[0].enabled = false // Monday disabled

    const pinia = createPinia()
    setActivePinia(pinia)
    const adapter = createMemoryAdapter({ shifts: [shiftDisabledMon], persons: PERSONS })
    const store = usePlannerStore()
    store.setAdapter(adapter)
    await store.init()

    const { result, unmount } = withSetup(() =>
      useProgress(computed(() => [MONDAY]))
    )

    expect(result.value.required).toBe(0)
    expect(result.value.ratio).toBe(0)
    unmount()
  })
})

describe('useWeekProgress', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('covers exactly 7 days starting from Monday', async () => {
    await initStore([])

    const { result, unmount } = withSetup(() =>
      useWeekProgress(computed(() => new Date(MONDAY + 'T00:00:00Z')))
    )

    // SHIFT_A needs 2 persons per day × 7 days = 14 required
    expect(result.value.required).toBe(14)
    unmount()
  })
})
