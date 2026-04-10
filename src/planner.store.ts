import { ref, computed, shallowRef } from 'vue'
import { defineStore } from 'pinia'
import { useRefHistory, useDebounceFn } from '@vueuse/core'
import type {
  PlannerData, Person, Shift, Assignments,
  AssignmentRow, ShiftWeekConfig, WeekdayIndex, DateRange,
} from './planner.types'
import { makeDefaultWeekConfig } from './planner.types'
import type { PersistenceAdapter } from './planner.types'
import { localAdapter } from './planner.adapter'

// Adapter is injected after auth resolves — defaults to local.
// Call usePlannerStore().setAdapter(adapter) from app root once auth is known.
let _adapter: PersistenceAdapter = localAdapter

export const usePlannerStore = defineStore('planner', () => {

  // ── State ──────────────────────────────────────────────────────────────────
  const data = ref<PlannerData>({ shifts: [], persons: [], assignments: {} })

  // Tracks which date ranges have already been loaded from the server.
  // Prevents redundant network requests when scrolling back to a seen window.
  const loadedRanges = ref<DateRange[]>([])

  const isLoading = ref(false)
  const isDirty   = ref(false)
  const error     = ref<string | null>(null)

  // ── Adapter injection ──────────────────────────────────────────────────────
  function setAdapter(adapter: PersistenceAdapter): void {
    _adapter = adapter
  }

  // ── Overfull hook ──────────────────────────────────────────────────────────
  let _overfullCallback: ((dayIso: string, shiftId: string, count: number, required: number) => void) | null = null
  function onOverfull(cb: typeof _overfullCallback): void { _overfullCallback = cb }

  // ── Undo / Redo ────────────────────────────────────────────────────────────
  const { undo, redo, canUndo, canRedo, history, pause, resume, clear } =
    useRefHistory(data, { deep: true, capacity: 50 })

  // ── Dirty tracking (local-only) ────────────────────────────────────────────
  // For remote adapters, individual mutations write directly — no batch save.
  // isDirty is kept for UI indicator compatibility.
  function markDirty(): void { isDirty.value = true }
  function markClean(): void { isDirty.value = false }

  // ── Init — load Shifts, Persons, and an initial assignment window ─────────
  async function init(): Promise<void> {
    isLoading.value = true; error.value = null; pause()
    try {
      const [shifts, persons] = await Promise.all([
        _adapter.loadShifts(),
        _adapter.loadPersons(),
      ])
      data.value.shifts  = shifts.map(s => ({ ...s, weekConfig: s.weekConfig ?? makeDefaultWeekConfig() }))
      data.value.persons = persons
      data.value.assignments = {}
      loadedRanges.value = []
      clear()

      // Load an initial window: 8 weeks back to 8 weeks forward.
      // For the localAdapter this covers everything meaningful without windowing.
      // For remote adapters this is the first eager fetch; further ranges are
      // loaded lazily by useInfiniteScroll as the user scrolls.
      const today = new Date()
      const from  = offsetDate(today, -56)   // 8 weeks back
      const to    = offsetDate(today, +56)   // 8 weeks forward
      await loadRange({ from, to })
    } catch (e) {
      error.value = e instanceof Error ? e.message : 'Ladefehler'
    } finally {
      // resume(true) commits the post-init state, advancing last.value to a
      // snapshot that has shifts/persons loaded. Then clear() empties the undo
      // stack so canUndo stays false until the user makes the first real change.
      // Without this two-step, clear() leaves last.value pointing at the
      // pre-init empty snapshot, causing isSafeState() to block the first undo.
      resume(true); clear(); isLoading.value = false
    }
  }

  /** Returns YYYY-MM-DD for `base` ± `days` */
  function offsetDate(base: Date, days: number): string {
    const d = new Date(base)
    d.setDate(d.getDate() + days)
    return d.toISOString().slice(0, 10)
  }

  // ── Windowed assignment loading ────────────────────────────────────────────
  // Called by useInfiniteScroll when a new date window becomes visible.
  // Already-loaded ranges are skipped. New rows are merged into data.value.assignments.

  function isRangeLoaded(range: DateRange): boolean {
    return loadedRanges.value.some(r => r.from <= range.from && r.to >= range.to)
  }

  async function loadRange(range: DateRange): Promise<void> {
    if (isRangeLoaded(range)) return
    try {
      const rows = await _adapter.loadAssignments(range)
      for (const row of rows) {
        if (!data.value.assignments[row.dayIso])               data.value.assignments[row.dayIso] = {}
        if (!data.value.assignments[row.dayIso][row.shiftId])  data.value.assignments[row.dayIso][row.shiftId] = []
        const cell   = data.value.assignments[row.dayIso][row.shiftId]
        const person = data.value.persons.find(p => p.id === row.personId)
        if (person && !cell.find(p => p.id === row.personId)) cell.push(person)
      }
      // Merge the loaded range into the known-loaded list
      loadedRanges.value.push(range)
    } catch (e) {
      error.value = e instanceof Error ? e.message : 'Ladefehler (Bereich)'
    }
  }

  // ── Computed ───────────────────────────────────────────────────────────────
  const shifts      = computed<Shift[]>(() => data.value.shifts)
  const persons     = computed<Person[]>(() => data.value.persons)
  const assignments = computed<Assignments>(() => data.value.assignments)

  // ── Assignment helpers ─────────────────────────────────────────────────────
  function ensureCell(dayIso: string, shiftId: string): void {
    if (!data.value.assignments[dayIso]) data.value.assignments[dayIso] = {}
    if (!data.value.assignments[dayIso][shiftId]) data.value.assignments[dayIso][shiftId] = []
  }

  function getCell(dayIso: string, shiftId: string): Person[] {
    return data.value.assignments[dayIso]?.[shiftId] ?? []
  }

  async function setCell(dayIso: string, shiftId: string, incoming: Person[]): Promise<void> {
    ensureCell(dayIso, shiftId)
    const prev    = [...(data.value.assignments[dayIso][shiftId] ?? [])]
    const seen    = new Set<string>()
    const deduped = incoming.filter(p => { if (seen.has(p.id)) return false; seen.add(p.id); return true })

    data.value.assignments[dayIso][shiftId] = deduped
    markDirty()

    // Overfull check
    const cfg = getShiftDayConfig(shiftId, dayIso)
    if (cfg?.enabled && deduped.length > cfg.personsRequired) {
      _overfullCallback?.(dayIso, shiftId, deduped.length, cfg.personsRequired)
    }

    // Remote: write only the delta
    const added   = deduped.filter(p => !prev.find(q => q.id === p.id))
    const removed = prev.filter(p => !deduped.find(q => q.id === p.id))

    try {
      await Promise.all([
        ...added.map(p => _adapter.upsertAssignment({
          id: `${dayIso}_${shiftId}_${p.id}`,
          dayIso, shiftId, personId: p.id,
        })),
        ...removed.map(p => _adapter.deleteAssignment(`${dayIso}_${shiftId}_${p.id}`)),
      ])
      markClean()
    } catch (e) {
      error.value = e instanceof Error ? e.message : 'Speicherfehler'
    }
  }

  async function assignPerson(dayIso: string, shiftId: string, person: Person): Promise<void> {
    ensureCell(dayIso, shiftId)
    const cell = data.value.assignments[dayIso][shiftId]
    if (cell.find(p => p.id === person.id)) return
    cell.push({ ...person })
    markDirty()
    try {
      await _adapter.upsertAssignment({
        id: `${dayIso}_${shiftId}_${person.id}`,
        dayIso, shiftId, personId: person.id,
      })
      markClean()
    } catch (e) { error.value = e instanceof Error ? e.message : 'Speicherfehler' }
  }

  async function removePersonFromCell(dayIso: string, shiftId: string, personId: string): Promise<void> {
    const cell = data.value.assignments[dayIso]?.[shiftId]
    if (!cell) return
    data.value.assignments[dayIso][shiftId] = cell.filter(p => p.id !== personId)
    markDirty()
    try {
      await _adapter.deleteAssignment(`${dayIso}_${shiftId}_${personId}`)
      markClean()
    } catch (e) { error.value = e instanceof Error ? e.message : 'Speicherfehler' }
  }

  // ── Persons CRUD ───────────────────────────────────────────────────────────
  async function addPerson(name: string, color: string): Promise<Person> {
    const p: Person = { id: 'p' + Date.now(), name: name.trim(), color }
    data.value.persons.push(p)
    markDirty()
    try { await _adapter.savePerson(p); markClean() }
    catch (e) { error.value = e instanceof Error ? e.message : 'Speicherfehler' }
    return p
  }

  async function removePerson(personId: string): Promise<void> {
    data.value.persons = data.value.persons.filter(p => p.id !== personId)
    for (const day of Object.values(data.value.assignments))
      for (const sid of Object.keys(day))
        day[sid] = day[sid].filter(p => p.id !== personId)
    markDirty()
    try { await _adapter.deletePerson(personId); markClean() }
    catch (e) { error.value = e instanceof Error ? e.message : 'Speicherfehler' }
  }

  // ── Shifts CRUD ────────────────────────────────────────────────────────────
  async function addShift(name: string, color: string): Promise<Shift> {
    const s: Shift = { id: 's' + Date.now(), name: name.trim(), color, weekConfig: makeDefaultWeekConfig() }
    data.value.shifts.push(s)
    markDirty()
    try { await _adapter.saveShift(s); markClean() }
    catch (e) { error.value = e instanceof Error ? e.message : 'Speicherfehler' }
    return s
  }

  async function removeShift(shiftId: string): Promise<void> {
    data.value.shifts = data.value.shifts.filter(s => s.id !== shiftId)
    for (const day of Object.values(data.value.assignments)) delete day[shiftId]
    markDirty()
    try { await _adapter.deleteShift(shiftId); markClean() }
    catch (e) { error.value = e instanceof Error ? e.message : 'Speicherfehler' }
  }

  async function saveShiftOrder(): Promise<void> {
    markDirty()
    try {
      await Promise.all(data.value.shifts.map(s => _adapter.saveShift(s)))
      markClean()
    } catch (e) {
      error.value = e instanceof Error ? e.message : 'Speicherfehler'
    }
  }

  async function updateShiftConfig(shiftId: string, weekConfig: ShiftWeekConfig): Promise<void> {
    const s = data.value.shifts.find(s => s.id === shiftId)
    if (!s) return
    s.weekConfig = weekConfig
    markDirty()
    try { await _adapter.saveShift(s); markClean() }
    catch (e) { error.value = e instanceof Error ? e.message : 'Speicherfehler' }
  }

  function getShiftDayConfig(shiftId: string, dayIso: string) {
    const shift = data.value.shifts.find(s => s.id === shiftId)
    if (!shift) return null
    const dow = ((new Date(dayIso + 'T00:00:00').getDay() + 6) % 7) as WeekdayIndex
    return shift.weekConfig[dow]
  }

  function cellOverfull(dayIso: string, shiftId: string): boolean {
    const cfg = getShiftDayConfig(shiftId, dayIso)
    if (!cfg || !cfg.enabled) return false
    return (data.value.assignments[dayIso]?.[shiftId]?.length ?? 0) > cfg.personsRequired
  }

  // ── Undo / Redo with diff labels ───────────────────────────────────────────
  function isSafeState(d: PlannerData): boolean {
    const hasData    = data.value.shifts.length > 0 || data.value.persons.length > 0
    if (!hasData) return true
    const wouldEmpty = d.shifts.length === 0 && d.persons.length === 0
    return !wouldEmpty
  }

  function diffLabel(before: PlannerData, after: PlannerData): string {
    const bpIds = new Set(before.persons.map(p => p.id))
    const apIds = new Set(after.persons.map(p => p.id))
    const addedP   = after.persons.find(p => !bpIds.has(p.id))
    const removedP = before.persons.find(p => !apIds.has(p.id))
    if (addedP)   return `Person "${addedP.name}" hinzugefügt`
    if (removedP) return `Person "${removedP.name}" entfernt`

    const bsIds = new Set(before.shifts.map(s => s.id))
    const asIds = new Set(after.shifts.map(s => s.id))
    const addedS   = after.shifts.find(s => !bsIds.has(s.id))
    const removedS = before.shifts.find(s => !asIds.has(s.id))
    if (addedS)   return `Dienst "${addedS.name}" hinzugefügt`
    if (removedS) return `Dienst "${removedS.name}" entfernt`

    const allDays = new Set([...Object.keys(before.assignments), ...Object.keys(after.assignments)])
    for (const day of allDays) {
      const allShifts = new Set([
        ...Object.keys(before.assignments[day] ?? {}),
        ...Object.keys(after.assignments[day]  ?? {}),
      ])
      for (const sid of allShifts) {
        const b = (before.assignments[day]?.[sid] ?? []).map(p => p.id).sort().join(',')
        const a = (after.assignments[day]?.[sid]  ?? []).map(p => p.id).sort().join(',')
        if (b === a) continue
        const shiftName = after.shifts.find(s => s.id === sid)?.name ?? sid
        const d = new Date(day + 'T00:00:00')
        const dl = `${d.getDate()}.${d.getMonth() + 1}.`
        const afterArr  = after.assignments[day]?.[sid]  ?? []
        const beforeArr = before.assignments[day]?.[sid] ?? []
        if (afterArr.length > beforeArr.length) {
          const added = afterArr.find(p => !beforeArr.some(q => q.id === p.id))
          return `${added?.name ?? '?'} → ${shiftName} (${dl})`
        }
        if (afterArr.length < beforeArr.length) {
          const removed = beforeArr.find(p => !afterArr.some(q => q.id === p.id))
          return `${removed?.name ?? '?'} aus ${shiftName} entfernt (${dl})`
        }
        return `${shiftName} geändert (${dl})`
      }
    }
    return 'Änderung rückgängig'
  }

  function undoAndSave(): string {
    if (!canUndo.value) return ''
    const target = history.value[1]?.snapshot
    if (target && !isSafeState(target as unknown as PlannerData)) {
      return 'Undo nicht möglich (würde alle Daten löschen)'
    }
    const before = JSON.parse(JSON.stringify(data.value)) as PlannerData
    undo()
    markDirty()
    return diffLabel(data.value, before)
  }

  function redoAndSave(): string {
    if (!canRedo.value) return ''
    const before = JSON.parse(JSON.stringify(data.value)) as PlannerData
    redo()
    markDirty()
    return diffLabel(before, data.value)
  }

  return {
    data, isLoading, isDirty, error, loadedRanges,
    shifts, persons, assignments,
    undo: undoAndSave, redo: redoAndSave, canUndo, canRedo, history,
    setAdapter, onOverfull,
    init, loadRange, isRangeLoaded,
    ensureCell, getCell, setCell,
    assignPerson, removePersonFromCell,
    addPerson, removePerson,
    addShift, removeShift, saveShiftOrder,
    updateShiftConfig, getShiftDayConfig, cellOverfull,
  }
})
