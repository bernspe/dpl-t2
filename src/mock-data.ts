/**
 * mock-data.ts
 *
 * Ready-to-use test fixtures for the Dienstplaner.
 * Covers: persons, shifts, traits, assignments, and a rich set of wishes.
 *
 * Usage in tests or dev seeding:
 *   import { seedLocalStorage } from './mock-data'
 *   seedLocalStorage()        // call once in app entry for dev mode
 *
 * Usage in Vitest:
 *   import { MOCK_PERSONS, MOCK_WISHES } from './mock-data'
 */

import type { Person, Shift, PersonTraits, AssignmentRow, WishRow } from './planner.types'
import { makeDefaultWeekConfig } from './planner.types'

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Returns an ISO date string relative to today */
function relDay(offsetDays: number): string {
  const d = new Date()
  d.setDate(d.getDate() + offsetDays)
  return d.toISOString().slice(0, 10)
}

/** Mon of current week + offset days */
function thisWeekDay(offsetFromMonday: number): string {
  const d    = new Date()
  const dow  = (d.getDay() + 6) % 7   // 0=Mon
  d.setDate(d.getDate() - dow + offsetFromMonday)
  return d.toISOString().slice(0, 10)
}

// ── Persons ───────────────────────────────────────────────────────────────────

export const MOCK_PERSONS: Person[] = [
  { id: 'p1', name: 'Anna Becker',    color: '#10b981' },
  { id: 'p2', name: 'Jonas Müller',   color: '#f43f5e' },
  { id: 'p3', name: 'Sara Weiss',     color: '#f59e0b' },
  { id: 'p4', name: 'Lukas Fischer',  color: '#3b82f6' },
  { id: 'p5', name: 'Maria Schmidt',  color: '#8b5cf6' },
  { id: 'p6', name: 'Tom Richter',    color: '#ec4899' },
  { id: 'p7', name: 'Eva Hoffmann',   color: '#14b8a6' },
  { id: 'p8', name: 'Max Schneider',  color: '#f97316' },
]

// ── Shifts ────────────────────────────────────────────────────────────────────

const früh   = makeDefaultWeekConfig()
const spät   = makeDefaultWeekConfig()
const nacht  = makeDefaultWeekConfig()

// Frühschicht: 6h net, 30min break, 2 persons required, no weekends
früh[5].enabled = false;  früh[5].personsRequired = 0
früh[6].enabled = false;  früh[6].personsRequired = 0
;([0,1,2,3,4] as const).forEach(d => {
  früh[d].personsRequired = 2
  früh[d].durationHours   = 6
  früh[d].breakMinutes    = 30
})

// Spätschicht: 8h net, 45min break, 2 persons, Sat 1 person, Sun closed
spät[6].enabled = false
;([0,1,2,3,4] as const).forEach(d => {
  spät[d].personsRequired = 2
  spät[d].durationHours   = 8
  spät[d].breakMinutes    = 45
})
spät[5].personsRequired = 1

// Nachtschicht: 10h, 1 person, runs every day
;([0,1,2,3,4,5,6] as const).forEach(d => {
  nacht[d].personsRequired = 1
  nacht[d].durationHours   = 10
  nacht[d].breakMinutes    = 60
})

export const MOCK_SHIFTS: Shift[] = [
  { id: 's1', name: 'Frühschicht',  color: '#f59e0b', weekConfig: früh  },
  { id: 's2', name: 'Spätschicht',  color: '#3b82f6', weekConfig: spät  },
  { id: 's3', name: 'Nachtschicht', color: '#8b5cf6', weekConfig: nacht },
]

// ── Traits ────────────────────────────────────────────────────────────────────

export const MOCK_TRAITS: PersonTraits[] = [
  { personId: 'p1', skills: ['ICU', 'OR'],       traits: ['senior'],           maxShiftsPerWeek: 5 },
  { personId: 'p2', skills: ['OR'],               traits: ['nightShiftCapable'], maxShiftsPerWeek: 4 },
  { personId: 'p3', skills: ['ICU'],              traits: ['partTime'],          maxShiftsPerWeek: 3 },
  { personId: 'p4', skills: ['OR', 'ICU'],        traits: ['nightShiftCapable'], maxShiftsPerWeek: 5 },
  { personId: 'p5', skills: [],                   traits: ['partTime'],          maxShiftsPerWeek: 3 },
  { personId: 'p6', skills: ['OR'],               traits: ['senior'],            maxShiftsPerWeek: 5 },
  { personId: 'p7', skills: ['ICU'],              traits: [],                    maxShiftsPerWeek: 5 },
  { personId: 'p8', skills: [],                   traits: ['nightShiftCapable'], maxShiftsPerWeek: 5 },
]

// ── Assignments (current + next week) ─────────────────────────────────────────

export const MOCK_ASSIGNMENTS: AssignmentRow[] = [
  // This week — Mon
  { id: `${thisWeekDay(0)}_s1_p1`, dayIso: thisWeekDay(0), shiftId: 's1', personId: 'p1' },
  { id: `${thisWeekDay(0)}_s1_p3`, dayIso: thisWeekDay(0), shiftId: 's1', personId: 'p3' },
  { id: `${thisWeekDay(0)}_s2_p2`, dayIso: thisWeekDay(0), shiftId: 's2', personId: 'p2' },
  { id: `${thisWeekDay(0)}_s2_p6`, dayIso: thisWeekDay(0), shiftId: 's2', personId: 'p6' },
  { id: `${thisWeekDay(0)}_s3_p8`, dayIso: thisWeekDay(0), shiftId: 's3', personId: 'p8' },

  // This week — Tue
  { id: `${thisWeekDay(1)}_s1_p4`, dayIso: thisWeekDay(1), shiftId: 's1', personId: 'p4' },
  { id: `${thisWeekDay(1)}_s1_p7`, dayIso: thisWeekDay(1), shiftId: 's1', personId: 'p7' },
  { id: `${thisWeekDay(1)}_s2_p5`, dayIso: thisWeekDay(1), shiftId: 's2', personId: 'p5' },
  { id: `${thisWeekDay(1)}_s3_p2`, dayIso: thisWeekDay(1), shiftId: 's3', personId: 'p2' },

  // This week — Wed (intentionally over-staffed on Frühschicht to demo overfull)
  { id: `${thisWeekDay(2)}_s1_p1`, dayIso: thisWeekDay(2), shiftId: 's1', personId: 'p1' },
  { id: `${thisWeekDay(2)}_s1_p3`, dayIso: thisWeekDay(2), shiftId: 's1', personId: 'p3' },
  { id: `${thisWeekDay(2)}_s1_p7`, dayIso: thisWeekDay(2), shiftId: 's1', personId: 'p7' }, // ← 3rd person, overfull
  { id: `${thisWeekDay(2)}_s2_p6`, dayIso: thisWeekDay(2), shiftId: 's2', personId: 'p6' },
  { id: `${thisWeekDay(2)}_s3_p8`, dayIso: thisWeekDay(2), shiftId: 's3', personId: 'p8' },

  // This week — Thu
  { id: `${thisWeekDay(3)}_s1_p2`, dayIso: thisWeekDay(3), shiftId: 's1', personId: 'p2' },
  { id: `${thisWeekDay(3)}_s2_p4`, dayIso: thisWeekDay(3), shiftId: 's2', personId: 'p4' },
  { id: `${thisWeekDay(3)}_s2_p1`, dayIso: thisWeekDay(3), shiftId: 's2', personId: 'p1' },
  { id: `${thisWeekDay(3)}_s3_p6`, dayIso: thisWeekDay(3), shiftId: 's3', personId: 'p6' },

  // This week — Fri
  { id: `${thisWeekDay(4)}_s1_p3`, dayIso: thisWeekDay(4), shiftId: 's1', personId: 'p3' },
  { id: `${thisWeekDay(4)}_s1_p5`, dayIso: thisWeekDay(4), shiftId: 's1', personId: 'p5' },
  { id: `${thisWeekDay(4)}_s2_p7`, dayIso: thisWeekDay(4), shiftId: 's2', personId: 'p7' },
  { id: `${thisWeekDay(4)}_s3_p4`, dayIso: thisWeekDay(4), shiftId: 's3', personId: 'p4' },

  // Next week — Mon/Tue partially filled
  { id: `${thisWeekDay(7)}_s1_p6`, dayIso: thisWeekDay(7), shiftId: 's1', personId: 'p6' },
  { id: `${thisWeekDay(7)}_s3_p2`, dayIso: thisWeekDay(7), shiftId: 's3', personId: 'p2' },
  { id: `${thisWeekDay(8)}_s2_p1`, dayIso: thisWeekDay(8), shiftId: 's2', personId: 'p1' },
  { id: `${thisWeekDay(8)}_s2_p3`, dayIso: thisWeekDay(8), shiftId: 's2', personId: 'p3' },
]

// ── Wishes ────────────────────────────────────────────────────────────────────
// Covers all testable scenarios:
//   - Whole-day unavailability
//   - Shift-specific unavailability
//   - Preferred day / shift
//   - Conflict with existing assignment (p3 unavailable Wed but assigned)
//   - Future wishes

export const MOCK_WISHES: WishRow[] = [
  // ── p1 (Anna Becker): prefers Frühschicht Mon, unavailable next Fri ────────
  {
    id:       'w1',
    personId: 'p1',
    dayIso:   thisWeekDay(0),   // This Mon
    shiftId:  's1',
    type:     'preferred',
    note:     'Kann früh gut',
  },
  {
    id:       'w2',
    personId: 'p1',
    dayIso:   thisWeekDay(11),  // Next Fri
    type:     'unavailable',
    note:     'Arzttermin',
  },

  // ── p2 (Jonas Müller): unavailable Tue whole day, prefers Nachtschicht ─────
  {
    id:       'w3',
    personId: 'p2',
    dayIso:   thisWeekDay(1),   // This Tue
    type:     'unavailable',
    note:     'Krankheit',
  },
  {
    id:       'w4',
    personId: 'p2',
    dayIso:   thisWeekDay(7),   // Next Mon
    shiftId:  's3',
    type:     'preferred',
    note:     'Nacht passt besser',
  },

  // ── p3 (Sara Weiss): unavailable Wed (but assigned to Frühschicht) ─────────
  // → This tests the conflict-warning scenario
  {
    id:       'w5',
    personId: 'p3',
    dayIso:   thisWeekDay(2),   // This Wed — CONFLICT with assignment
    type:     'unavailable',
    note:     'Kind krank',
  },
  {
    id:       'w6',
    personId: 'p3',
    dayIso:   thisWeekDay(4),   // This Fri
    shiftId:  's1',
    type:     'preferred',
  },

  // ── p4 (Lukas Fischer): only Spätschicht preferred all week ─────────────────
  ...([0,1,2,3,4] as const).map((d, i) => ({
    id:       `w${7 + i}`,
    personId: 'p4',
    dayIso:   thisWeekDay(d),
    shiftId:  's2',
    type:     'preferred' as const,
    note:     'Spät wegen Pendeln',
  })),

  // ── p5 (Maria Schmidt): part-time, unavailable Mon/Tue/Wed ──────────────────
  ...([0,1,2] as const).map((d, i) => ({
    id:       `w${12 + i}`,
    personId: 'p5',
    dayIso:   thisWeekDay(d),
    type:     'unavailable' as const,
    note:     'Teilzeit',
  })),

  // ── p6 (Tom Richter): prefers Spätschicht Thu, unavailable Fri (Nacht) ──────
  {
    id:       'w15',
    personId: 'p6',
    dayIso:   thisWeekDay(3),
    shiftId:  's2',
    type:     'preferred',
  },
  {
    id:       'w16',
    personId: 'p6',
    dayIso:   thisWeekDay(4),
    shiftId:  's3',
    type:     'unavailable',
    note:     'Wochenende Auszeit',
  },

  // ── p7 (Eva Hoffmann): unavailable next Mon (whole day) ─────────────────────
  {
    id:       'w17',
    personId: 'p7',
    dayIso:   thisWeekDay(7),
    type:     'unavailable',
    note:     'Urlaub',
  },

  // ── p8 (Max Schneider): prefers Nacht all week ───────────────────────────────
  ...([0,1,2,3,4,5,6] as const).map((d, i) => ({
    id:       `w${18 + i}`,
    personId: 'p8',
    dayIso:   thisWeekDay(d),
    shiftId:  's3',
    type:     'preferred' as const,
    note:     'Nachtschicht bevorzugt',
  })),
]

// ── Seed function — writes mock data to localStorage ─────────────────────────
// Call once in main.ts or a dev plugin:
//   if (import.meta.env.DEV) seedLocalStorage()

export function seedLocalStorage(): void {
  localStorage.setItem('dp-shifts-v1',      JSON.stringify(MOCK_SHIFTS))
  localStorage.setItem('dp-persons-v1',     JSON.stringify(MOCK_PERSONS))
  localStorage.setItem('dp-traits-v1',      JSON.stringify(MOCK_TRAITS))
  localStorage.setItem('dp-assignments-v1', JSON.stringify(MOCK_ASSIGNMENTS))
  localStorage.setItem('dp-wishes-v1',      JSON.stringify(MOCK_WISHES))
  console.info('[Dienstplaner] Mock data seeded to localStorage.')
}

// ── clearLocalStorage — reset to clean state ──────────────────────────────────
export function clearLocalStorage(): void {
  ['dp-shifts-v1','dp-persons-v1','dp-traits-v1','dp-assignments-v1','dp-wishes-v1']
    .forEach(k => localStorage.removeItem(k))
  console.info('[Dienstplaner] localStorage cleared.')
}
