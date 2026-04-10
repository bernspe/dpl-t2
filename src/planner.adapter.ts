/**
 * planner.adapter.ts
 *
 * Three adapter implementations:
 *   localAdapter      — localStorage, no auth required, full-blob load/save
 *   createSupabaseAdapter — Supabase (primary production path)
 *   createDRFAdapter  — Django REST Framework (alternative production path)
 *
 * The factory function selectAdapter() picks the right one based on auth state.
 */

import type {
  PersistenceAdapter, Shift, Person, PersonTraits,
  AssignmentRow, WishRow, DateRange,
} from './planner.types'
import { makeDefaultWeekConfig } from './planner.types'

// ─────────────────────────────────────────────────────────────────────────────
// Shared helpers
// ─────────────────────────────────────────────────────────────────────────────

function uuid(): string {
  return crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

const DEFAULT_SHIFTS: Shift[] = [
  { id: 's1', name: 'Frühschicht',  color: '#f59e0b', weekConfig: makeDefaultWeekConfig() },
  { id: 's2', name: 'Spätschicht',  color: '#3b82f6', weekConfig: makeDefaultWeekConfig() },
  { id: 's3', name: 'Nachtschicht', color: '#8b5cf6', weekConfig: makeDefaultWeekConfig() },
]
const DEFAULT_PERSONS: Person[] = [
  { id: 'p1', name: 'Anna Becker',  color: '#10b981' },
  { id: 'p2', name: 'Jonas Müller', color: '#f43f5e' },
  { id: 'p3', name: 'Sara Weiss',   color: '#f59e0b' },
]

// ─────────────────────────────────────────────────────────────────────────────
// 1. localStorage adapter — unauthenticated / offline / testing
// ─────────────────────────────────────────────────────────────────────────────
//
// Stores everything in a single JSON blob per key.
// Assignments and Wishes are stored in full (no windowing needed for local use).
// The "range" parameter in loadAssignments / loadWishes is used as a filter
// so the interface contract is satisfied, but nothing is sent to a server.

const LS = {
  SHIFTS:      'dp-shifts-v1',
  PERSONS:     'dp-persons-v1',
  ASSIGNMENTS: 'dp-assignments-v1',   // JSON: AssignmentRow[]
  WISHES:      'dp-wishes-v1',        // JSON: WishRow[]
  TRAITS:      'dp-traits-v1',        // JSON: PersonTraits[]
}

function lsGet<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) as T : fallback
  } catch { return fallback }
}

function lsSet(key: string, value: unknown): void {
  localStorage.setItem(key, JSON.stringify(value))
}

export const localAdapter: PersistenceAdapter = {
  // Shifts
  async loadShifts()          { return lsGet<Shift[]>(LS.SHIFTS, DEFAULT_SHIFTS) },
  async saveShift(s)          {
    const list = lsGet<Shift[]>(LS.SHIFTS, DEFAULT_SHIFTS)
    const idx  = list.findIndex(x => x.id === s.id)
    idx >= 0 ? list.splice(idx, 1, s) : list.push(s)
    lsSet(LS.SHIFTS, list)
  },
  async deleteShift(id)       {
    lsSet(LS.SHIFTS, lsGet<Shift[]>(LS.SHIFTS, []).filter(s => s.id !== id))
  },

  // Persons
  async loadPersons()         { return lsGet<Person[]>(LS.PERSONS, DEFAULT_PERSONS) },
  async savePerson(p)         {
    const list = lsGet<Person[]>(LS.PERSONS, DEFAULT_PERSONS)
    const idx  = list.findIndex(x => x.id === p.id)
    idx >= 0 ? list.splice(idx, 1, p) : list.push(p)
    lsSet(LS.PERSONS, list)
  },
  async deletePerson(id)      {
    lsSet(LS.PERSONS, lsGet<Person[]>(LS.PERSONS, []).filter(p => p.id !== id))
  },

  // Traits
  async loadTraits()          { return lsGet<PersonTraits[]>(LS.TRAITS, []) },
  async saveTrait(t)          {
    const list = lsGet<PersonTraits[]>(LS.TRAITS, [])
    const idx  = list.findIndex(x => x.personId === t.personId)
    idx >= 0 ? list.splice(idx, 1, t) : list.push(t)
    lsSet(LS.TRAITS, list)
  },

  // Assignments — filter locally by range
  async loadAssignments(range) {
    const all = lsGet<AssignmentRow[]>(LS.ASSIGNMENTS, [])
    return all.filter(r => r.dayIso >= range.from && r.dayIso <= range.to)
  },
  async upsertAssignment(row) {
    const list = lsGet<AssignmentRow[]>(LS.ASSIGNMENTS, [])
    const idx  = list.findIndex(x => x.id === row.id)
    idx >= 0 ? list.splice(idx, 1, row) : list.push({ ...row, id: row.id || uuid() })
    lsSet(LS.ASSIGNMENTS, list)
  },
  async deleteAssignment(id)  {
    lsSet(LS.ASSIGNMENTS, lsGet<AssignmentRow[]>(LS.ASSIGNMENTS, []).filter(r => r.id !== id))
  },

  // Wishes — filter locally by range
  async loadWishes(range) {
    const all = lsGet<WishRow[]>(LS.WISHES, [])
    return all.filter(r => r.dayIso >= range.from && r.dayIso <= range.to)
  },
  async upsertWish(row) {
    const list = lsGet<WishRow[]>(LS.WISHES, [])
    const idx  = list.findIndex(x => x.id === row.id)
    idx >= 0 ? list.splice(idx, 1, row) : list.push({ ...row, id: row.id || uuid() })
    lsSet(LS.WISHES, list)
  },
  async deleteWish(id) {
    lsSet(LS.WISHES, lsGet<WishRow[]>(LS.WISHES, []).filter(r => r.id !== id))
  },
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. Supabase adapter — primary production path
// ─────────────────────────────────────────────────────────────────────────────
//
// Table schema (see supabase/migrations/ for full SQL):
//   shifts      (id, name, color, required_skills, week_config, org_id)
//   persons     (id, name, color, org_id)
//   person_traits (person_id, skills, traits, max_shifts_per_week, org_id)
//   assignments (id, day_iso, shift_id, person_id, org_id)   ← index on day_iso
//   wishes      (id, person_id, day_iso, shift_id, type, note, org_id)  ← index on day_iso
//
// RLS policies ensure users only see their own org's data.
// The supabase client must be authenticated before calling any method.

export type SupabaseClient = {
  from(table: string): SupabaseQueryBuilder
}

type SupabaseQueryBuilder = {
  select(cols?: string): SupabaseQueryBuilder
  insert(data: object | object[]): SupabaseQueryBuilder
  upsert(data: object | object[], opts?: object): SupabaseQueryBuilder
  update(data: object): SupabaseQueryBuilder
  delete(): SupabaseQueryBuilder
  eq(col: string, val: unknown): SupabaseQueryBuilder
  gte(col: string, val: unknown): SupabaseQueryBuilder
  lte(col: string, val: unknown): SupabaseQueryBuilder
  then(resolve: (r: { data: unknown; error: unknown }) => void): Promise<void>
}

async function sbQuery<T>(builder: SupabaseQueryBuilder): Promise<T> {
  return new Promise((resolve, reject) => {
    builder.then(({ data, error }) => {
      if (error) reject(new Error((error as { message?: string }).message ?? String(error)))
      else resolve(data as T)
    })
  })
}

export function createSupabaseAdapter(supabase: SupabaseClient): PersistenceAdapter {
  const q = (table: string) => supabase.from(table)

  // Supabase uses snake_case columns — map to camelCase here

  function toShift(row: Record<string, unknown>): Shift {
    return {
      id:             row.id as string,
      name:           row.name as string,
      color:          row.color as string,
      requiredSkills: (row.required_skills as string[] | undefined) ?? [],
      weekConfig:     (row.week_config as Shift['weekConfig']) ?? makeDefaultWeekConfig(),
    }
  }

  function fromShift(s: Shift) {
    return {
      id:              s.id,
      name:            s.name,
      color:           s.color,
      required_skills: s.requiredSkills ?? [],
      week_config:     s.weekConfig,
    }
  }

  function toAssignmentRow(row: Record<string, unknown>): AssignmentRow {
    return {
      id:       row.id as string,
      dayIso:   row.day_iso as string,
      shiftId:  row.shift_id as string,
      personId: row.person_id as string,
    }
  }

  function toWishRow(row: Record<string, unknown>): WishRow {
    return {
      id:       row.id as string,
      personId: row.person_id as string,
      dayIso:   row.day_iso as string,
      shiftId:  row.shift_id as string | undefined,
      type:     row.type as WishRow['type'],
      note:     row.note as string | undefined,
    }
  }

  return {
    // ── Shifts ────────────────────────────────────────────────────────────────
    async loadShifts() {
      const rows = await sbQuery<Record<string, unknown>[]>(q('shifts').select())
      return rows.map(toShift)
    },
    async saveShift(s) {
      await sbQuery(q('shifts').upsert(fromShift(s), { onConflict: 'id' }))
    },
    async deleteShift(id) {
      await sbQuery(q('shifts').delete().eq('id', id))
    },

    // ── Persons ───────────────────────────────────────────────────────────────
    async loadPersons() {
      return sbQuery<Person[]>(q('persons').select('id,name,color'))
    },
    async savePerson(p) {
      await sbQuery(q('persons').upsert(p, { onConflict: 'id' }))
    },
    async deletePerson(id) {
      await sbQuery(q('persons').delete().eq('id', id))
    },

    // ── Traits ────────────────────────────────────────────────────────────────
    async loadTraits() {
      const rows = await sbQuery<Record<string, unknown>[]>(
        q('person_traits').select('person_id,skills,traits,max_shifts_per_week')
      )
      return rows.map(r => ({
        personId:        r.person_id as string,
        skills:          (r.skills as string[]) ?? [],
        traits:          (r.traits as string[]) ?? [],
        maxShiftsPerWeek: r.max_shifts_per_week as number | undefined,
      }))
    },
    async saveTrait(t) {
      await sbQuery(q('person_traits').upsert({
        person_id:          t.personId,
        skills:             t.skills,
        traits:             t.traits,
        max_shifts_per_week: t.maxShiftsPerWeek,
      }, { onConflict: 'person_id' }))
    },

    // ── Assignments (windowed) ────────────────────────────────────────────────
    async loadAssignments(range) {
      const rows = await sbQuery<Record<string, unknown>[]>(
        q('assignments')
          .select('id,day_iso,shift_id,person_id')
          .gte('day_iso', range.from)
          .lte('day_iso', range.to)
      )
      return rows.map(toAssignmentRow)
    },
    async upsertAssignment(row) {
      await sbQuery(q('assignments').upsert({
        id:        row.id || uuid(),
        day_iso:   row.dayIso,
        shift_id:  row.shiftId,
        person_id: row.personId,
      }, { onConflict: 'day_iso,shift_id,person_id' }))
    },
    async deleteAssignment(id) {
      await sbQuery(q('assignments').delete().eq('id', id))
    },

    // ── Wishes (windowed) ─────────────────────────────────────────────────────
    async loadWishes(range) {
      const rows = await sbQuery<Record<string, unknown>[]>(
        q('wishes')
          .select('id,person_id,day_iso,shift_id,type,note')
          .gte('day_iso', range.from)
          .lte('day_iso', range.to)
      )
      return rows.map(toWishRow)
    },
    async upsertWish(row) {
      await sbQuery(q('wishes').upsert({
        id:        row.id || uuid(),
        person_id: row.personId,
        day_iso:   row.dayIso,
        shift_id:  row.shiftId,
        type:      row.type,
        note:      row.note,
      }, { onConflict: 'id' }))
    },
    async deleteWish(id) {
      await sbQuery(q('wishes').delete().eq('id', id))
    },
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. Django REST Framework adapter — alternative production path
// ─────────────────────────────────────────────────────────────────────────────
//
// Expected DRF endpoints:
//   GET/POST/PATCH/DELETE /api/shifts/
//   GET/POST/PATCH/DELETE /api/persons/
//   GET/POST/PATCH/DELETE /api/person-traits/
//   GET /api/assignments/?from=YYYY-MM-DD&to=YYYY-MM-DD
//   POST/PATCH/DELETE /api/assignments/
//   GET /api/wishes/?from=YYYY-MM-DD&to=YYYY-MM-DD
//   POST/PATCH/DELETE /api/wishes/
//
// Authentication: Bearer JWT token in Authorization header.
// The token is read from useAuth().getToken().

export function createDRFAdapter(baseUrl: string, getToken: () => string | null): PersistenceAdapter {
  async function request<T>(
    path: string,
    method = 'GET',
    body?: unknown,
  ): Promise<T> {
    const token = getToken()
    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    if (token) headers['Authorization'] = `Bearer ${token}`

    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
    if (!res.ok) {
      const detail = await res.text().catch(() => res.statusText)
      throw new Error(`${method} ${path} → ${res.status}: ${detail}`)
    }
    if (res.status === 204) return undefined as T
    return res.json()
  }

  // DRF uses snake_case field names — same mapping as Supabase adapter
  function toShift(row: Record<string, unknown>): Shift {
    return {
      id:             row.id as string,
      name:           row.name as string,
      color:          row.color as string,
      requiredSkills: (row.required_skills as string[]) ?? [],
      weekConfig:     (row.week_config as Shift['weekConfig']) ?? makeDefaultWeekConfig(),
    }
  }

  return {
    // ── Shifts ────────────────────────────────────────────────────────────────
    async loadShifts() {
      const rows = await request<Record<string, unknown>[]>('/api/shifts/')
      return rows.map(toShift)
    },
    async saveShift(s) {
      const body = { id: s.id, name: s.name, color: s.color,
        required_skills: s.requiredSkills, week_config: s.weekConfig }
      await request(`/api/shifts/${s.id}/`, 'PATCH', body)
        .catch(() => request('/api/shifts/', 'POST', body))
    },
    async deleteShift(id) {
      await request(`/api/shifts/${id}/`, 'DELETE')
    },

    // ── Persons ───────────────────────────────────────────────────────────────
    async loadPersons() {
      return request<Person[]>('/api/persons/')
    },
    async savePerson(p) {
      await request(`/api/persons/${p.id}/`, 'PATCH', p)
        .catch(() => request('/api/persons/', 'POST', p))
    },
    async deletePerson(id) {
      await request(`/api/persons/${id}/`, 'DELETE')
    },

    // ── Traits ────────────────────────────────────────────────────────────────
    async loadTraits() {
      const rows = await request<Record<string, unknown>[]>('/api/person-traits/')
      return rows.map(r => ({
        personId:         r.person_id as string,
        skills:           (r.skills as string[]) ?? [],
        traits:           (r.traits as string[]) ?? [],
        maxShiftsPerWeek: r.max_shifts_per_week as number | undefined,
      }))
    },
    async saveTrait(t) {
      const body = { person_id: t.personId, skills: t.skills, traits: t.traits,
        max_shifts_per_week: t.maxShiftsPerWeek }
      await request(`/api/person-traits/${t.personId}/`, 'PATCH', body)
        .catch(() => request('/api/person-traits/', 'POST', body))
    },

    // ── Assignments (windowed) ────────────────────────────────────────────────
    async loadAssignments(range) {
      return request<AssignmentRow[]>(`/api/assignments/?from=${range.from}&to=${range.to}`)
    },
    async upsertAssignment(row) {
      const body = { id: row.id, day_iso: row.dayIso, shift_id: row.shiftId, person_id: row.personId }
      await request(`/api/assignments/${row.id}/`, 'PATCH', body)
        .catch(() => request('/api/assignments/', 'POST', body))
    },
    async deleteAssignment(id) {
      await request(`/api/assignments/${id}/`, 'DELETE')
    },

    // ── Wishes (windowed) ─────────────────────────────────────────────────────
    async loadWishes(range) {
      const rows = await request<Record<string, unknown>[]>(
        `/api/wishes/?from=${range.from}&to=${range.to}`
      )
      return rows.map(r => ({
        id:       r.id as string,
        personId: r.person_id as string,
        dayIso:   r.day_iso as string,
        shiftId:  r.shift_id as string | undefined,
        type:     r.type as WishRow['type'],
        note:     r.note as string | undefined,
      }))
    },
    async upsertWish(row) {
      const body = { id: row.id, person_id: row.personId, day_iso: row.dayIso,
        shift_id: row.shiftId, type: row.type, note: row.note }
      await request(`/api/wishes/${row.id}/`, 'PATCH', body)
        .catch(() => request('/api/wishes/', 'POST', body))
    },
    async deleteWish(id) {
      await request(`/api/wishes/${id}/`, 'DELETE')
    },
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. In-memory adapter — for controlled/prop-driven usage (library mode)
// ─────────────────────────────────────────────────────────────────────────────
//
// All data lives in JS arrays. Mutations are applied immediately in-memory.
// Use this when the parent component manages data via props/emits instead of
// a backend. Optionally seed with initial data.

export interface MemoryAdapterSeed {
  shifts?:      Shift[]
  persons?:     Person[]
  assignments?: AssignmentRow[]
  wishes?:      WishRow[]
  traits?:      PersonTraits[]
}

export function createMemoryAdapter(seed?: MemoryAdapterSeed): PersistenceAdapter {
  let shifts      = [...(seed?.shifts      ?? DEFAULT_SHIFTS)]
  let persons     = [...(seed?.persons     ?? DEFAULT_PERSONS)]
  let assignments = [...(seed?.assignments ?? [])]
  let wishes      = [...(seed?.wishes      ?? [])]
  let traits      = [...(seed?.traits      ?? [])]

  return {
    async loadShifts()    { return [...shifts] },
    async saveShift(s)    {
      const idx = shifts.findIndex(x => x.id === s.id)
      idx >= 0 ? shifts.splice(idx, 1, s) : shifts.push(s)
    },
    async deleteShift(id) { shifts = shifts.filter(s => s.id !== id) },

    async loadPersons()    { return [...persons] },
    async savePerson(p)    {
      const idx = persons.findIndex(x => x.id === p.id)
      idx >= 0 ? persons.splice(idx, 1, p) : persons.push(p)
    },
    async deletePerson(id) { persons = persons.filter(p => p.id !== id) },

    async loadTraits()    { return [...traits] },
    async saveTrait(t)    {
      const idx = traits.findIndex(x => x.personId === t.personId)
      idx >= 0 ? traits.splice(idx, 1, t) : traits.push(t)
    },

    async loadAssignments(range) {
      return assignments.filter(r => r.dayIso >= range.from && r.dayIso <= range.to)
    },
    async upsertAssignment(row) {
      const idx = assignments.findIndex(x => x.id === row.id)
      idx >= 0
        ? assignments.splice(idx, 1, row)
        : assignments.push({ ...row, id: row.id || uuid() })
    },
    async deleteAssignment(id) { assignments = assignments.filter(r => r.id !== id) },

    async loadWishes(range) {
      return wishes.filter(r => r.dayIso >= range.from && r.dayIso <= range.to)
    },
    async upsertWish(row) {
      const idx = wishes.findIndex(x => x.id === row.id)
      idx >= 0
        ? wishes.splice(idx, 1, row)
        : wishes.push({ ...row, id: row.id || uuid() })
    },
    async deleteWish(id) { wishes = wishes.filter(r => r.id !== id) },
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Adapter factory — call this once in the app root
// ─────────────────────────────────────────────────────────────────────────────

export type AdapterMode = 'local' | 'supabase' | 'drf'

export interface AdapterOptions {
  mode:       AdapterMode
  supabase?:  SupabaseClient       // required when mode === 'supabase'
  drfBaseUrl?: string              // required when mode === 'drf'
  getToken?:  () => string | null  // required when mode === 'drf'
}

export function selectAdapter(opts: AdapterOptions): PersistenceAdapter {
  switch (opts.mode) {
    case 'supabase':
      if (!opts.supabase) throw new Error('supabase client required')
      return createSupabaseAdapter(opts.supabase)

    case 'drf':
      if (!opts.drfBaseUrl || !opts.getToken)
        throw new Error('drfBaseUrl and getToken required')
      return createDRFAdapter(opts.drfBaseUrl, opts.getToken)

    default:
      return localAdapter
  }
}
