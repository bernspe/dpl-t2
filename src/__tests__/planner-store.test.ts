import { describe, it, expect, beforeEach } from 'vitest'
import { nextTick } from 'vue'
import { flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryAdapter } from '../planner.adapter'
import { makeDefaultWeekConfig } from '../planner.types'
import { usePlannerStore } from '../planner.store'
import { relDate } from './setup'
import { MOCK_SHIFTS, MOCK_PERSONS, MOCK_ASSIGNMENTS } from '../mock-data'
import type { Person } from '../planner.types'

// ── Helpers ───────────────────────────────────────────────────────────────────

function makeAdapter(seed?: Parameters<typeof createMemoryAdapter>[0]) {
  return createMemoryAdapter({
    shifts:      MOCK_SHIFTS,
    persons:     MOCK_PERSONS,
    assignments: MOCK_ASSIGNMENTS,
    ...seed,
  })
}

/** ISO string for the Monday of the current UTC week */
function thisMonday(): string {
  const d   = new Date()
  const dow = (d.getUTCDay() + 6) % 7   // Mon=0 … Sun=6
  d.setUTCDate(d.getUTCDate() - dow)
  d.setUTCHours(0, 0, 0, 0)
  return d.toISOString().slice(0, 10)
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('usePlannerStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  // ── init ───────────────────────────────────────────────────────────────────

  it('loads shifts and persons on init', async () => {
    const store = usePlannerStore()
    store.setAdapter(makeAdapter())
    await store.init()

    expect(store.shifts).toHaveLength(MOCK_SHIFTS.length)
    expect(store.persons).toHaveLength(MOCK_PERSONS.length)
  })

  it('marks loadedRanges after init', async () => {
    const store = usePlannerStore()
    store.setAdapter(makeAdapter())
    await store.init()

    expect(store.loadedRanges.length).toBeGreaterThan(0)
  })

  it('sets isLoading false after init completes', async () => {
    const store = usePlannerStore()
    store.setAdapter(makeAdapter())
    await store.init()

    expect(store.isLoading).toBe(false)
  })

  it('merges assignment rows into in-memory structure', async () => {
    const store = usePlannerStore()
    store.setAdapter(makeAdapter())
    await store.init()

    const mon = thisMonday()
    // MOCK_ASSIGNMENTS has p1 on s1 on Monday
    const cell = store.getCell(mon, 's1')
    expect(cell.some(p => p.id === 'p1')).toBe(true)
  })

  // ── getCell / setCell ──────────────────────────────────────────────────────

  it('getCell returns empty array for unknown cell', async () => {
    const store = usePlannerStore()
    store.setAdapter(makeAdapter({ assignments: [] }))
    await store.init()

    expect(store.getCell(relDate(30), 'does-not-exist')).toEqual([])
  })

  it('setCell adds persons and persists to adapter', async () => {
    const store = usePlannerStore()
    const adapter = makeAdapter({ assignments: [] })
    store.setAdapter(adapter)
    await store.init()

    const day = relDate(10)
    const p: Person = { id: 'p1', name: 'Anna', color: '#10b981' }
    await store.setCell(day, 's1', [p])

    expect(store.getCell(day, 's1')).toHaveLength(1)
    // Verify adapter persistence
    const rows = await adapter.loadAssignments({ from: day, to: day })
    expect(rows).toHaveLength(1)
    expect(rows[0].personId).toBe('p1')
  })

  it('setCell deduplicates persons with the same id', async () => {
    const store = usePlannerStore()
    store.setAdapter(makeAdapter({ assignments: [] }))
    await store.init()

    const p: Person = { id: 'p1', name: 'Anna', color: '#10b981' }
    await store.setCell(relDate(5), 's1', [p, p, p])

    expect(store.getCell(relDate(5), 's1')).toHaveLength(1)
  })

  it('setCell removes persons no longer in the list', async () => {
    const store = usePlannerStore()
    store.setAdapter(makeAdapter({ assignments: [] }))
    await store.init()

    const p1: Person = { id: 'p1', name: 'Anna', color: '#10b981' }
    const p2: Person = { id: 'p2', name: 'Jonas', color: '#f43f5e' }
    const day = relDate(8)

    await store.setCell(day, 's1', [p1, p2])
    await store.setCell(day, 's1', [p1])

    expect(store.getCell(day, 's1')).toHaveLength(1)
    expect(store.getCell(day, 's1')[0].id).toBe('p1')
  })

  // ── assignPerson / removePersonFromCell ────────────────────────────────────

  it('assignPerson adds a person to an empty cell', async () => {
    const store = usePlannerStore()
    store.setAdapter(makeAdapter({ assignments: [] }))
    await store.init()

    const day = relDate(12)
    await store.assignPerson(day, 's1', MOCK_PERSONS[0])

    expect(store.getCell(day, 's1')).toContainEqual(expect.objectContaining({ id: MOCK_PERSONS[0].id }))
  })

  it('assignPerson does not duplicate', async () => {
    const store = usePlannerStore()
    store.setAdapter(makeAdapter({ assignments: [] }))
    await store.init()

    const day = relDate(13)
    const p = MOCK_PERSONS[0]
    await store.assignPerson(day, 's1', p)
    await store.assignPerson(day, 's1', p)

    expect(store.getCell(day, 's1')).toHaveLength(1)
  })

  it('removePersonFromCell removes only the target person', async () => {
    const store = usePlannerStore()
    store.setAdapter(makeAdapter({ assignments: [] }))
    await store.init()

    const [p1, p2] = MOCK_PERSONS
    const day = relDate(15)
    await store.assignPerson(day, 's1', p1)
    await store.assignPerson(day, 's1', p2)
    await store.removePersonFromCell(day, 's1', p1.id)

    const cell = store.getCell(day, 's1')
    expect(cell).toHaveLength(1)
    expect(cell[0].id).toBe(p2.id)
  })

  // ── Persons CRUD ───────────────────────────────────────────────────────────

  it('addPerson appends to store and adapter', async () => {
    const store = usePlannerStore()
    const adapter = makeAdapter()
    store.setAdapter(adapter)
    await store.init()

    const before = store.persons.length
    await store.addPerson('Neu Person', '#abc')

    expect(store.persons).toHaveLength(before + 1)
    const loaded = await adapter.loadPersons()
    expect(loaded.some(p => p.name === 'Neu Person')).toBe(true)
  })

  it('removePerson removes from store and clears assignments', async () => {
    const store = usePlannerStore()
    store.setAdapter(makeAdapter())
    await store.init()

    const p1id = 'p1'
    const before = store.persons.length
    await store.removePerson(p1id)

    expect(store.persons).toHaveLength(before - 1)
    for (const day of Object.values(store.assignments))
      for (const cell of Object.values(day))
        expect(cell.every(p => p.id !== p1id)).toBe(true)
  })

  // ── Shifts CRUD ────────────────────────────────────────────────────────────

  it('addShift appends with default weekConfig', async () => {
    const store = usePlannerStore()
    store.setAdapter(makeAdapter())
    await store.init()

    await store.addShift('Neue Schicht', '#123456')
    expect(store.shifts.some(s => s.name === 'Neue Schicht')).toBe(true)
  })

  it('removeShift removes from store', async () => {
    const store = usePlannerStore()
    store.setAdapter(makeAdapter())
    await store.init()

    const id = store.shifts[0].id
    await store.removeShift(id)
    expect(store.shifts.some(s => s.id === id)).toBe(false)
  })

  it('updateShiftConfig persists new config', async () => {
    const store = usePlannerStore()
    store.setAdapter(makeAdapter())
    await store.init()

    const shift = store.shifts[0]
    const newConfig = makeDefaultWeekConfig()
    newConfig[0].personsRequired = 5
    await store.updateShiftConfig(shift.id, newConfig)

    expect(store.shifts.find(s => s.id === shift.id)?.weekConfig[0].personsRequired).toBe(5)
  })

  // ── cellOverfull ───────────────────────────────────────────────────────────

  it('cellOverfull returns false when cell is within capacity', async () => {
    const store = usePlannerStore()
    store.setAdapter(makeAdapter({ assignments: [] }))
    await store.init()

    // Frühschicht (s1) requires 2 on weekdays — use a known Monday
    const mon = thisMonday()
    await store.assignPerson(mon, 's1', MOCK_PERSONS[0])
    await store.assignPerson(mon, 's1', MOCK_PERSONS[1])

    expect(store.cellOverfull(mon, 's1')).toBe(false)
  })

  it('cellOverfull returns true when over capacity', async () => {
    const store = usePlannerStore()
    store.setAdapter(makeAdapter({ assignments: [] }))
    await store.init()

    const mon = thisMonday()
    await store.assignPerson(mon, 's1', MOCK_PERSONS[0])
    await store.assignPerson(mon, 's1', MOCK_PERSONS[1])
    await store.assignPerson(mon, 's1', MOCK_PERSONS[2]) // 3rd > required 2

    expect(store.cellOverfull(mon, 's1')).toBe(true)
  })

  // ── Undo / Redo ────────────────────────────────────────────────────────────

  it('canUndo is false before any change', async () => {
    const store = usePlannerStore()
    store.setAdapter(makeAdapter({ assignments: [] }))
    await store.init()
    await flushPromises()

    expect(store.canUndo).toBe(false)
  })

  it('canUndo becomes true after a mutation', async () => {
    const store = usePlannerStore()
    store.setAdapter(makeAdapter({ assignments: [] }))
    await store.init()
    await flushPromises()

    const day = relDate(20)
    await store.assignPerson(day, 's1', MOCK_PERSONS[0])
    await flushPromises()

    expect(store.canUndo).toBe(true)
  })

  it('undo reverts last assignment change', async () => {
    const store = usePlannerStore()
    store.setAdapter(makeAdapter({ assignments: [] }))
    await store.init()
    await flushPromises()

    const day = relDate(20)
    await store.assignPerson(day, 's1', MOCK_PERSONS[0])
    await flushPromises()

    expect(store.getCell(day, 's1')).toHaveLength(1)
    store.undo()
    expect(store.getCell(day, 's1')).toHaveLength(0)
  })

  it('redo re-applies undone change', async () => {
    const store = usePlannerStore()
    store.setAdapter(makeAdapter({ assignments: [] }))
    await store.init()
    await flushPromises()

    const day = relDate(21)
    await store.assignPerson(day, 's1', MOCK_PERSONS[0])
    await flushPromises()

    store.undo()
    store.redo()

    expect(store.getCell(day, 's1')).toHaveLength(1)
  })

  // ── loadRange ──────────────────────────────────────────────────────────────

  it('loadRange does not re-fetch already loaded ranges', async () => {
    const store = usePlannerStore()
    let callCount = 0
    const adapter = createMemoryAdapter()
    const origLoad = adapter.loadAssignments.bind(adapter)
    adapter.loadAssignments = async (range) => { callCount++; return origLoad(range) }

    store.setAdapter(adapter)
    await store.init()

    const firstCount = callCount
    // init already loaded ±8 weeks — requesting a sub-range should be skipped
    await store.loadRange({ from: relDate(-10), to: relDate(10) })

    expect(callCount).toBe(firstCount)
  })

  // ── error handling ─────────────────────────────────────────────────────────

  it('sets error state when adapter throws', async () => {
    const store = usePlannerStore()
    const adapter = createMemoryAdapter()
    adapter.loadShifts = async () => { throw new Error('Netzwerkfehler') }
    store.setAdapter(adapter)
    await store.init()

    expect(store.error).toMatch(/Netzwerkfehler|Ladefehler/)
  })
})
