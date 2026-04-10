<template>
  <div class="planner" tabindex="0" @keydown="onKeydown">

    <PlannerHeader
      v-model:view="view"
      :label="headerLabel"
      :can-undo="planner.canUndo"
      :can-redo="planner.canRedo"
      :history-length="planner.history.length"
      :is-loading="planner.isLoading"
      :is-dirty="planner.isDirty"
      :has-error="!!planner.error"
      @prev="navigatePrev"
      @next="navigateNext"
      @today="goToToday"
      @undo="onUndo"
      @redo="onRedo"
      @add-person="showAddPerson = true"
    />

    <ShiftBar
      :progress="shiftBarProgress"
      :progress-label="headerLabel"
    />

    <TableView
      v-if="view === 'table'"
      ref="tableViewRef"
      :today-iso="todayIso"
      @open-assign="openAssign"
    />

    <CalendarView
      v-else
      :month-start="calMonthDate"
      :today-iso="todayIso"
      @open-assign="openAssign"
    />

    <PersonsSidebar />

    <AddPersonModal   v-if="showAddPerson" @close="showAddPerson = false" />
    <AssignPersonModal v-if="assignTarget" :target="assignTarget" @close="assignTarget = null" />
    <ToastNotification />

  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue'
import { useToast } from './composables/useToast'
import { usePlannerStore } from './planner.store'
import { usePersonsStore } from './persons.store'
import { isoDate, getWeekStart, MONTH_NAMES } from './composables/useDateHelpers'
import { useMonthProgress, useWeekProgress } from './composables/useProgress'
import { localAdapter, createMemoryAdapter, selectAdapter } from './planner.adapter'

import PlannerHeader     from './components/PlannerHeader.vue'
import ShiftBar          from './components/ShiftBar.vue'
import TableView         from './components/TableView.vue'
import CalendarView      from './components/CalendarView.vue'
import PersonsSidebar    from './components/PersonsSidebar.vue'
import AddPersonModal    from './components/AddPersonModal.vue'
import AssignPersonModal from './components/AssignPersonModal.vue'
import ToastNotification from './components/ToastNotification.vue'

import type { AddPersonTarget, Shift, Person, AssignmentRow, WishRow, PersonTraits } from './planner.types'
import type { PersistenceAdapter, AdapterOptions } from './planner.adapter'

// ── Props ──────────────────────────────────────────────────────────────────────
//
// Adapter resolution order (first match wins):
//   1. adapter         — pre-built PersistenceAdapter instance
//   2. adapterConfig   — options passed to selectAdapter()
//   3. initialShifts / initialPersons / … provided — createMemoryAdapter() with seed
//   4. none            — localAdapter (localStorage, default standalone behaviour)
//
// Initial data props are only used when no adapter or adapterConfig is given.
// When a backend adapter is configured it is always the source of truth.

interface Props {
  /** Pre-built adapter instance — takes priority over all other options. */
  adapter?: PersistenceAdapter

  /** Adapter factory options — used when no pre-built adapter is provided. */
  adapterConfig?: AdapterOptions

  /** Seed data for in-memory mode (no adapter / adapterConfig given). */
  initialShifts?:      Shift[]
  initialPersons?:     Person[]
  initialAssignments?: AssignmentRow[]
  initialWishes?:      WishRow[]
  initialTraits?:      PersonTraits[]
}

const props = defineProps<Props>()

// ── Emits ─────────────────────────────────────────────────────────────────────
//
// Fired after every mutation once the component is initialised.
// `change` carries a full snapshot; `update:*` mirror v-model convention
// so consumers can bind `:initialShifts="shifts" @update:shifts="shifts = $event"`.

const emit = defineEmits<{
  /** Full snapshot of current state — fired on any change. */
  change: [payload: {
    shifts:      Shift[]
    persons:     Person[]
    assignments: AssignmentRow[]
    wishes:      WishRow[]
    traits:      PersonTraits[]
  }]
  'update:shifts':      [shifts: Shift[]]
  'update:persons':     [persons: Person[]]
  'update:assignments': [assignments: AssignmentRow[]]
  'update:wishes':      [wishes: WishRow[]]
  'update:traits':      [traits: PersonTraits[]]
}>()

// ── Stores ────────────────────────────────────────────────────────────────────
const planner      = usePlannerStore()
const personsStore = usePersonsStore()
const { show: showToast } = useToast()

// ── Flatten assignments → AssignmentRow[] for emits ───────────────────────────
const assignmentRows = computed<AssignmentRow[]>(() => {
  const rows: AssignmentRow[] = []
  for (const [dayIso, shifts] of Object.entries(planner.assignments)) {
    for (const [shiftId, persons] of Object.entries(shifts)) {
      for (const person of persons) {
        rows.push({ id: `${dayIso}_${shiftId}_${person.id}`, dayIso, shiftId, personId: person.id })
      }
    }
  }
  return rows
})

// ── Expose public API for template-ref access ─────────────────────────────────
defineExpose({
  getShifts:      (): Shift[]         => [...planner.shifts],
  getPersons:     (): Person[]        => [...planner.persons],
  getAssignments: (): AssignmentRow[] => assignmentRows.value,
  getWishes:      (): WishRow[]       => [...personsStore.wishes],
  getTraits:      (): PersonTraits[]  => [...personsStore.traits],
})

// ── Init ──────────────────────────────────────────────────────────────────────
const initialized = ref(false)

onMounted(async () => {
  // Resolve the adapter from props
  let resolvedAdapter: PersistenceAdapter

  if (props.adapter) {
    resolvedAdapter = props.adapter
  } else if (props.adapterConfig) {
    resolvedAdapter = selectAdapter(props.adapterConfig)
  } else if (
    props.initialShifts || props.initialPersons ||
    props.initialAssignments || props.initialWishes || props.initialTraits
  ) {
    resolvedAdapter = createMemoryAdapter({
      shifts:      props.initialShifts,
      persons:     props.initialPersons,
      assignments: props.initialAssignments,
      wishes:      props.initialWishes,
      traits:      props.initialTraits,
    })
  } else {
    resolvedAdapter = localAdapter
  }

  planner.setAdapter(resolvedAdapter)
  personsStore.setAdapter(resolvedAdapter)

  await Promise.all([planner.init(), personsStore.init()])

  initialized.value = true

  // Register drag-drop overfull warning
  planner.onOverfull((dayIso, shiftId, count, required) => {
    const shift = planner.shifts.find(s => s.id === shiftId)
    const d = new Date(dayIso + 'T00:00:00')
    const dateLabel = `${d.getDate()}.${d.getMonth() + 1}.`
    showToast(
      `⚠ ${shift?.name ?? shiftId} am ${dateLabel} überbelegt (${count}/${required})`,
      'warning', 4000
    )
  })
})

// ── Emit on every data change (after init) ────────────────────────────────────
watch(
  () => ({
    shifts:      planner.shifts,
    persons:     planner.persons,
    assignments: planner.assignments,
    wishes:      personsStore.wishes,
    traits:      personsStore.traits,
  }),
  () => {
    if (!initialized.value) return
    const snapshot = {
      shifts:      [...planner.shifts],
      persons:     [...planner.persons],
      assignments: assignmentRows.value,
      wishes:      [...personsStore.wishes],
      traits:      [...personsStore.traits],
    }
    emit('change', snapshot)
    emit('update:shifts',      snapshot.shifts)
    emit('update:persons',     snapshot.persons)
    emit('update:assignments', snapshot.assignments)
    emit('update:wishes',      snapshot.wishes)
    emit('update:traits',      snapshot.traits)
  },
  { deep: true }
)

// ── View & navigation ─────────────────────────────────────────────────────────
const today    = new Date()
const todayIso = isoDate(today)

const view         = ref<'table' | 'calendar'>('table')
const tableViewRef = ref<InstanceType<typeof TableView> | null>(null)
const monthOffset  = ref(0)
const calMonthDate = computed(() => new Date(today.getFullYear(), today.getMonth() + monthOffset.value, 1))

function navigatePrev(): void { if (view.value === 'calendar') monthOffset.value-- }
function navigateNext(): void { if (view.value === 'calendar') monthOffset.value++ }
function goToToday(): void {
  if (view.value === 'calendar') { monthOffset.value = 0; return }
  tableViewRef.value?.goToToday()
}

// ── Header label ──────────────────────────────────────────────────────────────
const headerLabel = computed<string>(() => {
  if (view.value === 'calendar')
    return `${MONTH_NAMES[calMonthDate.value.getMonth()]} ${calMonthDate.value.getFullYear()}`
  const kw   = tableViewRef.value?.currentWeek ?? 0
  const year = tableViewRef.value?.currentYear ?? today.getFullYear()
  return `KW ${kw} · ${year}`
})

// ── Progress ──────────────────────────────────────────────────────────────────
const calProgress   = useMonthProgress(calMonthDate)
const tableProgress = useWeekProgress(computed(() => getWeekStart(today, 0)))
const shiftBarProgress = computed(() =>
  view.value === 'calendar' ? calProgress.value : tableProgress.value
)

// ── Assign modal ──────────────────────────────────────────────────────────────
const assignTarget  = ref<AddPersonTarget | null>(null)
const showAddPerson = ref(false)

function openAssign(dayIso: string, shiftId: string): void {
  const shift = planner.shifts.find(s => s.id === shiftId)
  const d     = new Date(dayIso)
  assignTarget.value = {
    dayIso, shiftId,
    dayLabel:  `${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}`,
    shiftName: shift?.name ?? shiftId,
  }
}

// ── Keyboard shortcuts ────────────────────────────────────────────────────────
function onUndo(): void {
  if (!planner.canUndo) return
  const label = planner.undo()
  if (label) showToast(`↩ ${label}`, label.includes('nicht möglich') ? 'warning' : 'undo')
}
function onRedo(): void {
  if (!planner.canRedo) return
  const label = planner.redo()
  if (label) showToast(`↪ ${label}`, 'redo')
}
function onKeydown(e: KeyboardEvent): void {
  const mod = e.ctrlKey || e.metaKey
  if (mod && !e.shiftKey && e.key === 'z') { e.preventDefault(); onUndo() }
  if (mod && (e.key === 'y' || (e.shiftKey && e.key === 'z'))) { e.preventDefault(); onRedo() }
}
</script>

<style>
:root {
  --p-bg:#f8fafc; --p-sur:#ffffff; --p-sur-raised:#f1f5f9;
  --p-bdr:#e2e8f0; --p-bdr-subtle:#f1f5f9;
  --p-txt:#0f172a; --p-txt-muted:#64748b; --p-txt-subtle:#94a3b8;
  --p-accent:#3b82f6; --p-accent-hover:#2563eb; --p-accent-bg:#eff6ff; --p-accent-txt:#1d4ed8;
  --p-today-bg:#eff6ff; --p-today-txt:#1d4ed8; --p-today-bdr:#3b82f6;
  --p-weekend-bg:#fafafa;
  --p-danger:#f43f5e; --p-danger-bg:#fff1f2; --p-danger-txt:#be123c;
  --p-success:#10b981; --p-success-bg:#f0fdf4; --p-success-txt:#065f46;
  --p-chip-bg:#f1f5f9; --p-chip-bdr:#e2e8f0; --p-chip-hover-bg:#eff6ff; --p-chip-hover-bdr:#3b82f6;
  --p-input-bg:#f8fafc; --p-modal-overlay:rgba(15,23,42,.4);
  --p-wish-badge-bg:#eff6ff; --p-wish-badge-bdr:#3b82f6; --p-wish-badge-txt:#1d4ed8;
  --p-unavail-chip-bg:#fff1f2; --p-unavail-chip-bdr:#fda4af;
  --p-preferred-chip-bg:#f0fdf4; --p-preferred-chip-bdr:#6ee7b7;
  --p-select-preferred-bg:#f0fdf433;
}
.dark {
  --p-bg:#0f1117; --p-sur:#161b27; --p-sur-raised:#1e2535;
  --p-bdr:#2d3748; --p-bdr-subtle:#1e2535;
  --p-txt:#e2e8f0; --p-txt-muted:#64748b; --p-txt-subtle:#94a3b8;
  --p-accent:#3b82f6; --p-accent-hover:#2563eb; --p-accent-bg:#172554; --p-accent-txt:#93c5fd;
  --p-today-bg:#172554; --p-today-txt:#60a5fa; --p-today-bdr:#3b82f6;
  --p-weekend-bg:#1a1a2e;
  --p-danger:#f43f5e; --p-danger-bg:#450a0a; --p-danger-txt:#fca5a5;
  --p-success:#10b981; --p-success-bg:#052e16; --p-success-txt:#6ee7b7;
  --p-chip-bg:#1e2535; --p-chip-bdr:#2d3748; --p-chip-hover-bg:#172554; --p-chip-hover-bdr:#3b82f6;
  --p-input-bg:#0f1117; --p-modal-overlay:rgba(0,0,0,.6);
  --p-wish-badge-bg:#1e3a5f33; --p-wish-badge-bdr:#3b82f6; --p-wish-badge-txt:#93c5fd;
  --p-unavail-chip-bg:#450a0a33; --p-unavail-chip-bdr:#f43f5e55;
  --p-preferred-chip-bg:#052e1633; --p-preferred-chip-bdr:#10b98155;
  --p-select-preferred-bg:#052e1633;
}
</style>

<style scoped>
.planner {
  display: grid;
  grid-template-rows: auto auto 1fr;
  grid-template-columns: 1fr 240px;
  grid-template-areas: "header header" "shiftbar shiftbar" "main sidebar";
  height: 100vh;
  background: var(--p-bg); color: var(--p-txt);
  font-family: 'DM Sans', system-ui, sans-serif; font-size: 14px;
  transition: background .2s, color .2s;
}
</style>
