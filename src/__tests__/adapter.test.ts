import { describe, it, expect, beforeEach } from 'vitest'
import { createMemoryAdapter, localAdapter } from '../planner.adapter'
import { makeDefaultWeekConfig } from '../planner.types'
import type { Shift, Person, AssignmentRow, WishRow } from '../planner.types'

// ── Fixtures ──────────────────────────────────────────────────────────────────

const SHIFT: Shift = {
  id: 'sh1', name: 'Frühschicht', color: '#f59e0b', weekConfig: makeDefaultWeekConfig(),
}
const PERSON: Person = { id: 'p1', name: 'Anna', color: '#10b981' }

const ROW_MON: AssignmentRow = { id: 'a1', dayIso: '2025-04-07', shiftId: 'sh1', personId: 'p1' }
const ROW_FRI: AssignmentRow = { id: 'a2', dayIso: '2025-04-11', shiftId: 'sh1', personId: 'p1' }

const WISH_MON: WishRow = { id: 'w1', personId: 'p1', dayIso: '2025-04-07', type: 'preferred' }
const WISH_FRI: WishRow = { id: 'w2', personId: 'p1', dayIso: '2025-04-11', type: 'unavailable' }

// ── createMemoryAdapter ───────────────────────────────────────────────────────

describe('createMemoryAdapter', () => {

  describe('without seed', () => {
    it('returns default shifts when no seed given', async () => {
      const adapter = createMemoryAdapter()
      const shifts = await adapter.loadShifts()
      expect(shifts.length).toBeGreaterThan(0)
    })

    it('returns default persons when no seed given', async () => {
      const adapter = createMemoryAdapter()
      const persons = await adapter.loadPersons()
      expect(persons.length).toBeGreaterThan(0)
    })

    it('returns empty assignments when no seed given', async () => {
      const adapter = createMemoryAdapter({ persons: [], shifts: [] })
      const rows = await adapter.loadAssignments({ from: '2000-01-01', to: '2099-12-31' })
      expect(rows).toEqual([])
    })
  })

  describe('with seed', () => {
    it('loads seeded shifts', async () => {
      const adapter = createMemoryAdapter({ shifts: [SHIFT] })
      const shifts = await adapter.loadShifts()
      expect(shifts).toHaveLength(1)
      expect(shifts[0].id).toBe('sh1')
    })

    it('loads seeded persons', async () => {
      const adapter = createMemoryAdapter({ persons: [PERSON] })
      const persons = await adapter.loadPersons()
      expect(persons[0].name).toBe('Anna')
    })

    it('loads seeded assignments within range', async () => {
      const adapter = createMemoryAdapter({ assignments: [ROW_MON, ROW_FRI] })
      const rows = await adapter.loadAssignments({ from: '2025-04-07', to: '2025-04-09' })
      expect(rows).toHaveLength(1)
      expect(rows[0].id).toBe('a1')
    })

    it('filters assignments outside range', async () => {
      const adapter = createMemoryAdapter({ assignments: [ROW_MON, ROW_FRI] })
      const rows = await adapter.loadAssignments({ from: '2025-04-12', to: '2025-04-18' })
      expect(rows).toHaveLength(0)
    })

    it('loads seeded wishes within range', async () => {
      const adapter = createMemoryAdapter({ wishes: [WISH_MON, WISH_FRI] })
      const wishes = await adapter.loadWishes({ from: '2025-04-07', to: '2025-04-10' })
      expect(wishes).toHaveLength(1)
      expect(wishes[0].type).toBe('preferred')
    })
  })

  describe('mutations — shifts', () => {
    it('saves a new shift', async () => {
      const adapter = createMemoryAdapter({ shifts: [] })
      await adapter.saveShift(SHIFT)
      const shifts = await adapter.loadShifts()
      expect(shifts).toHaveLength(1)
      expect(shifts[0].name).toBe('Frühschicht')
    })

    it('updates an existing shift (upsert)', async () => {
      const adapter = createMemoryAdapter({ shifts: [SHIFT] })
      await adapter.saveShift({ ...SHIFT, name: 'Aktualisiert' })
      const shifts = await adapter.loadShifts()
      expect(shifts).toHaveLength(1)
      expect(shifts[0].name).toBe('Aktualisiert')
    })

    it('deletes a shift', async () => {
      const adapter = createMemoryAdapter({ shifts: [SHIFT] })
      await adapter.deleteShift('sh1')
      const shifts = await adapter.loadShifts()
      expect(shifts).toHaveLength(0)
    })
  })

  describe('mutations — persons', () => {
    it('saves and retrieves a person', async () => {
      const adapter = createMemoryAdapter({ persons: [] })
      await adapter.savePerson(PERSON)
      const persons = await adapter.loadPersons()
      expect(persons[0].id).toBe('p1')
    })

    it('deletes a person', async () => {
      const adapter = createMemoryAdapter({ persons: [PERSON] })
      await adapter.deletePerson('p1')
      const persons = await adapter.loadPersons()
      expect(persons).toHaveLength(0)
    })
  })

  describe('mutations — assignments', () => {
    it('upserts a new assignment', async () => {
      const adapter = createMemoryAdapter()
      await adapter.upsertAssignment(ROW_MON)
      const rows = await adapter.loadAssignments({ from: '2025-04-07', to: '2025-04-07' })
      expect(rows).toHaveLength(1)
    })

    it('updates an existing assignment (same id)', async () => {
      const adapter = createMemoryAdapter({ assignments: [ROW_MON] })
      await adapter.upsertAssignment({ ...ROW_MON, personId: 'p2' })
      const rows = await adapter.loadAssignments({ from: '2025-04-01', to: '2025-04-30' })
      expect(rows).toHaveLength(1)
      expect(rows[0].personId).toBe('p2')
    })

    it('deletes an assignment', async () => {
      const adapter = createMemoryAdapter({ assignments: [ROW_MON] })
      await adapter.deleteAssignment('a1')
      const rows = await adapter.loadAssignments({ from: '2025-04-01', to: '2025-04-30' })
      expect(rows).toHaveLength(0)
    })
  })

  describe('mutations — wishes', () => {
    it('upserts and deletes a wish', async () => {
      const adapter = createMemoryAdapter()
      await adapter.upsertWish(WISH_MON)
      let wishes = await adapter.loadWishes({ from: '2025-04-01', to: '2025-04-30' })
      expect(wishes).toHaveLength(1)

      await adapter.deleteWish('w1')
      wishes = await adapter.loadWishes({ from: '2025-04-01', to: '2025-04-30' })
      expect(wishes).toHaveLength(0)
    })
  })

  describe('mutations — traits', () => {
    it('saves and loads traits', async () => {
      const adapter = createMemoryAdapter()
      await adapter.saveTrait({ personId: 'p1', skills: ['ICU'], traits: ['senior'] })
      const traits = await adapter.loadTraits()
      const t = traits.find(x => x.personId === 'p1')
      expect(t?.skills).toContain('ICU')
    })

    it('upserts traits (same personId)', async () => {
      const adapter = createMemoryAdapter({
        traits: [{ personId: 'p1', skills: ['ICU'], traits: [] }],
      })
      await adapter.saveTrait({ personId: 'p1', skills: ['OR'], traits: ['senior'] })
      const traits = await adapter.loadTraits()
      expect(traits).toHaveLength(1)
      expect(traits[0].skills).toContain('OR')
      expect(traits[0].skills).not.toContain('ICU')
    })
  })
})

// ── localAdapter ──────────────────────────────────────────────────────────────

describe('localAdapter', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('returns default shifts when localStorage is empty', async () => {
    const shifts = await localAdapter.loadShifts()
    expect(shifts.length).toBeGreaterThan(0)
  })

  it('persists a saved shift across calls', async () => {
    const newShift: Shift = { id: 'x1', name: 'TestSchicht', color: '#000', weekConfig: makeDefaultWeekConfig() }
    await localAdapter.saveShift(newShift)
    const shifts = await localAdapter.loadShifts()
    expect(shifts.some(s => s.id === 'x1')).toBe(true)
  })

  it('filters assignments by date range', async () => {
    await localAdapter.upsertAssignment(ROW_MON)
    await localAdapter.upsertAssignment(ROW_FRI)
    const rows = await localAdapter.loadAssignments({ from: '2025-04-07', to: '2025-04-07' })
    expect(rows).toHaveLength(1)
    expect(rows[0].id).toBe('a1')
  })
})
