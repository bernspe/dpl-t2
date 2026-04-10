/**
 * @shift-planner/vue — public library entry point
 *
 * Usage in consumer app:
 *
 *   import { createApp } from 'vue'
 *   import { createPinia } from 'pinia'
 *   import { ShiftPlanner } from '@your-org/shift-planner'
 *   import '@your-org/shift-planner/style.css'
 *
 *   const app = createApp(App)
 *   app.use(createPinia())
 *   app.mount('#app')
 */

// ── Main component ────────────────────────────────────────────────────────────
export { default as ShiftPlanner } from './ShiftPlanner.vue'

// ── Domain types ──────────────────────────────────────────────────────────────
export type {
  Person,
  Shift,
  ShiftDayConfig,
  ShiftWeekConfig,
  WeekdayIndex,
  AssignmentRow,
  WishRow,
  WishType,
  Wish,
  PersonTraits,
  TraitKey,
  PlannerData,
  Assignments,
  DateRange,
  ProgressResult,
  DayEntry,
  CalendarDay,
  AddPersonTarget,
  PersistenceAdapter,
} from './planner.types'

export { DEFAULT_DAY_CONFIG, makeDefaultWeekConfig } from './planner.types'

// ── Adapters ──────────────────────────────────────────────────────────────────
export {
  localAdapter,
  createMemoryAdapter,
  createSupabaseAdapter,
  createDRFAdapter,
  selectAdapter,
} from './planner.adapter'

export type {
  AdapterOptions,
  AdapterMode,
  SupabaseClient,
  MemoryAdapterSeed,
} from './planner.adapter'
