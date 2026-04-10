# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev        # Start Vite dev server
npm run build      # Type-check (vue-tsc) + minify app build
npm run build:lib  # Build as npm library → dist/ (ES + CJS + types + CSS)
npm run preview    # Preview production build
npm run lint       # Oxlint + ESLint with --fix
npm run format     # Prettier format src/
```

Node version: `^20.19.0 || >=22.12.0`

## Architecture

**dpl-t2** is a Vue 3 shift planner (Dienstplaner) with infinite scroll, drag-and-drop assignments, and a swappable persistence backend.

### Adapter Pattern (Core)

All persistence goes through a `PersistenceAdapter` interface (`planner.types.ts`). Three implementations in `planner.adapter.ts`:
- **localAdapter** — localStorage blob, no auth
- **Supabase** — multi-tenant, windowed queries, JWT auth
- **DRF** — Django REST Framework, token auth

`ShiftPlanner.vue` calls `selectAdapter()` on mount to pick the right implementation based on auth state, then passes it to both stores via `setAdapter()`.

### Stores

**`planner.store.ts`** — Shifts and assignments
- `data` (PlannerData) holds all shift definitions and a nested `assignments` map: `{ [dayIso]: { [shiftId]: Person[] } }`
- Undo/redo via `useRefHistory(data, { deep: true, capacity: 50 })` — history is paused during init/load to avoid spurious entries
- `loadedRanges` tracks fetched date windows to avoid duplicate requests
- `setCell(dayIso, shiftId, persons)` is the mutation point — updates state and calls adapter

**`persons.store.ts`** — Persons, wishes, and traits
- Separate windowed loading for wishes (same range-tracking pattern)
- `WishRow.type` is `'preferred' | 'unavailable'`

### Windowed Loading

On init, ±8 weeks (~168 days) are loaded. `useInfiniteScroll.ts` uses Intersection Observers on sentinel elements at table edges to trigger `loadRange()` in 4-week chunks. Remote adapters query by `?from=X&to=Y`; already-loaded ranges are skipped.

### Drag-and-Drop

`useCellModel.ts` returns a cached computed ref for each cell plus `DRAG_OPTS` (uses `forceFallback: true` to work around sticky positioning issues). `vue-draggable-plus` wires the sidebar (drag source) to table/calendar cells (drop target).

### Data Formats

- **Local**: `PlannerData` blob — nested `assignments[dayIso][shiftId] = Person[]`
- **Remote**: flat `AssignmentRow` rows — `{ dayIso, shiftId, personId }`, merged into the same in-memory structure

### Library / npm usage

`src/index.ts` is the library entry point. The build (`vite.lib.config.ts`) uses `vite-plugin-dts` to emit type declarations alongside the ESM/CJS bundles. `vue` and `pinia` are `peerDependencies` — consumers provide their own instances.

**Adapter resolution order in `ShiftPlanner.vue`:**
1. `adapter` prop (pre-built `PersistenceAdapter`) — highest priority
2. `adapterConfig` prop (`AdapterOptions`) — calls `selectAdapter()`
3. Any `initialShifts/Persons/Assignments/Wishes/Traits` props → `createMemoryAdapter()` seeded with that data
4. None of the above → `localAdapter` (localStorage, standalone default)

**Emits fired after every mutation** (after `init()` completes):
- `change` — full snapshot `{ shifts, persons, assignments, wishes, traits }`
- `update:shifts`, `update:persons`, `update:assignments`, `update:wishes`, `update:traits`

**`defineExpose`** provides imperative access via template ref: `getShifts()`, `getPersons()`, `getAssignments()`, `getWishes()`, `getTraits()`.

### Key Files

| File | Role |
|------|------|
| `planner.types.ts` | All domain types + `PersistenceAdapter` interface |
| `planner.adapter.ts` | Three adapter implementations (local / Supabase / DRF) |
| `planner.store.ts` | Shift/assignment state, undo/redo, range loading |
| `persons.store.ts` | Person metadata, wishes, traits |
| `ShiftPlanner.vue` | Root orchestrator — view toggle, modal state, adapter selection |
| `composables/useDateHelpers.ts` | ISO date ops, week/month grid building, weekday labels |
| `composables/useInfiniteScroll.ts` | Sentinel-based lazy loading |
| `composables/useProgress.ts` | Progress ratio: filled / required across a date range |

## Code Style

- **No semicolons**, single quotes, 100-char line width (Prettier)
- **Strict TypeScript**: `noUncheckedIndexedAccess` is on — all array/object index access must handle `undefined`
- Path alias: `@/` → `./src/`
- UI labels are in **German** (Schicht, Dienst, Wunsch, etc.)

## Testing
- perform comprehensive testing
- 
