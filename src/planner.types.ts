// ── Core entities ─────────────────────────────────────────────────────────────

export interface Person {
  id: string
  name: string
  color: string
}

export type WeekdayIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6

export interface ShiftDayConfig {
  personsRequired: number
  durationHours:   number
  breakMinutes:    number
  enabled:         boolean
}

export type ShiftWeekConfig = Record<WeekdayIndex, ShiftDayConfig>

export const DEFAULT_DAY_CONFIG: ShiftDayConfig = {
  personsRequired: 1,
  durationHours:   8,
  breakMinutes:    30,
  enabled:         true,
}

export function makeDefaultWeekConfig(): ShiftWeekConfig {
  return Object.fromEntries(
    ([0,1,2,3,4,5,6] as WeekdayIndex[]).map(d => [d, { ...DEFAULT_DAY_CONFIG }])
  ) as ShiftWeekConfig
}

export interface Shift {
  id: string
  name: string
  color: string
  requiredSkills?: string[]
  weekConfig: ShiftWeekConfig
}

// ── Normalized row types (DB-friendly, query-able by date range) ──────────────

/** One person assigned to one shift on one day. Stored as a flat row. */
export interface AssignmentRow {
  id:        string   // UUID
  dayIso:    string   // 'YYYY-MM-DD' — indexed column
  shiftId:   string
  personId:  string
}

/** One wish entry. Stored as a flat row, queryable by dayIso range. */
export interface WishRow {
  id:       string
  personId: string
  dayIso:   string
  shiftId?: string          // undefined = whole day
  type:     WishType
  note?:    string
}

export type WishType = 'preferred' | 'unavailable'

/** In-memory representation expanded from rows + persons lookup */
export interface Wish extends WishRow {}

export type TraitKey = 'partTime' | 'nightShiftCapable' | 'senior' | string

export interface PersonTraits {
  personId: string
  skills:   string[]
  traits:   TraitKey[]
  maxShiftsPerWeek?: number
}

// ── Local (legacy blob) format — used by localStorage adapter only ────────────

export type Assignments = Record<string, Record<string, Person[]>>

export interface PlannerData {
  shifts:      Shift[]
  persons:     Person[]
  assignments: Assignments
}

// ── Date range for windowed queries ──────────────────────────────────────────

export interface DateRange {
  from: string   // 'YYYY-MM-DD'
  to:   string   // 'YYYY-MM-DD'
}

// ── Adapter interface — two load modes ───────────────────────────────────────
//
// Local (unauthenticated / offline):
//   loadPlanner / savePlanner operate on the full blob (localStorage).
//
// Remote (authenticated):
//   Shifts and Persons are small — loaded in full.
//   Assignments and Wishes are windowed — only the requested date range is fetched.
//   Mutations are granular (upsert/delete single rows), not full-blob saves.

export interface PersistenceAdapter {
  // ── Always available ────────────────────────────────────────────────────────
  loadShifts():                               Promise<Shift[]>
  saveShift(shift: Shift):                   Promise<void>
  deleteShift(shiftId: string):              Promise<void>

  loadPersons():                              Promise<Person[]>
  savePerson(person: Person):                Promise<void>
  deletePerson(personId: string):            Promise<void>

  loadTraits():                               Promise<PersonTraits[]>
  saveTrait(trait: PersonTraits):            Promise<void>

  // ── Windowed — only the requested range ────────────────────────────────────
  loadAssignments(range: DateRange):         Promise<AssignmentRow[]>
  upsertAssignment(row: AssignmentRow):      Promise<void>
  deleteAssignment(id: string):             Promise<void>

  loadWishes(range: DateRange):              Promise<WishRow[]>
  upsertWish(row: WishRow):                 Promise<void>
  deleteWish(id: string):                   Promise<void>
}

// ── Progress ──────────────────────────────────────────────────────────────────

export interface ProgressResult {
  required:       number
  filled:         number
  ratio:          number
  scheduledHours: number
  requiredHours:  number
}

// ── UI helpers ────────────────────────────────────────────────────────────────

export interface DayEntry {
  iso:       string
  weekday:   string
  label:     string
  isToday:   boolean
  isWeekend: boolean
}

export interface CalendarDay {
  iso:          string
  key:          string
  dayNum:       number
  isToday:      boolean
  isWeekend:    boolean
  inCurrentWeek: boolean
}

export interface AddPersonTarget {
  dayIso:    string
  shiftId:   string
  dayLabel:  string
  shiftName: string
}
