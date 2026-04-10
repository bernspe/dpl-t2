<template>
  <div class="calendar-grid">
    <div class="cal-scroll">
      <!-- Sticky weekday header -->
      <div class="cal-header">
        <div v-for="d in WEEKDAY_LABELS" :key="d" class="cal-weekday">{{ d }}</div>
      </div>

      <!-- Month grid -->
      <div class="cal-body">
        <div
          v-for="day in calendarDays"
          :key="day.key"
          class="cal-day"
          :class="{ 'cal-empty': !day.iso, today: day.isToday, weekend: day.isWeekend, 'in-month': day.inCurrentWeek }"
        >
          <template v-if="day.iso">
            <div class="cal-day-num">{{ day.dayNum }}</div>

            <div v-for="shift in planner.shifts" :key="shift.id" class="cal-shift-row">
              <div class="cal-shift-header">
                <span class="cal-shift-label" :style="{ color: shift.color }">{{ shift.name }}</span>
                <!-- Mini progress per cell -->
                <span
                  class="cal-cell-progress"
                  :class="cellProgressClass(day.iso, shift.id)"
                  :title="cellProgressTitle(day.iso, shift.id)"
                >{{ cellProgressText(day.iso, shift.id) }}</span>
              </div>

              <VueDraggable
                v-model="useCellModel(day.iso, shift.id).value"
                :group="{ name: 'persons', pull: true, put: true }"
                v-bind="DRAG_OPTS"
                class="cal-persons"
                ghost-class="ghost"
              >
                <span
                  v-for="p in useCellModel(day.iso, shift.id).value"
                  :key="p.id"
                  class="avatar sm draggable"
                  :class="{
                    unavailable: personsStore.isUnavailable(p.id, day.iso, shift.id),
                    preferred:   personsStore.isPreferred(p.id, day.iso, shift.id),
                    overfull:    planner.cellOverfull(day.iso, shift.id),
                  }"
                  :style="{ background: p.color }"
                  :title="p.name"
                >{{ initials(p.name) }}</span>
              </VueDraggable>
              <button class="cal-add" @click="$emit('openAssign', day.iso, shift.id)">＋</button>
            </div>
          </template>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { VueDraggable } from 'vue-draggable-plus'
import { usePlannerStore }  from '../planner.store'
import { usePersonsStore }  from '../persons.store'
import { useCellModel, DRAG_OPTS } from '../composables/useCellModel'
import { buildCalendarDays, WEEKDAY_LABELS, isoDate, isoDow } from '../composables/useDateHelpers'
import type { CalendarDay } from '../planner.types'

const props = defineProps<{
  monthStart: Date
  todayIso:   string
}>()
defineEmits<{ openAssign: [dayIso: string, shiftId: string] }>()

const planner      = usePlannerStore()
const personsStore = usePersonsStore()

const calendarDays = computed<CalendarDay[]>(() =>
  buildCalendarDays(props.monthStart, props.todayIso)
)

// ── Per-cell progress indicator ──────────────────────────────────────────────
function getCellConfig(dayIso: string, shiftId: string) {
  return planner.getShiftDayConfig(shiftId, dayIso)
}

function cellProgressText(dayIso: string, shiftId: string): string {
  const cfg = getCellConfig(dayIso, shiftId)
  if (!cfg || !cfg.enabled) return ''
  const filled = planner.getCell(dayIso, shiftId).length
  return `${Math.min(filled, cfg.personsRequired)}/${cfg.personsRequired}`
}

function cellProgressClass(dayIso: string, shiftId: string): string {
  const cfg = getCellConfig(dayIso, shiftId)
  if (!cfg || !cfg.enabled) return ''
  const filled = planner.getCell(dayIso, shiftId).length
  if (filled > cfg.personsRequired) return 'overfull'
  if (filled >= cfg.personsRequired) return 'full'
  if (filled > 0) return 'partial'
  return 'empty'
}

function cellProgressTitle(dayIso: string, shiftId: string): string {
  const cfg = getCellConfig(dayIso, shiftId)
  if (!cfg || !cfg.enabled) return ''
  const filled = planner.getCell(dayIso, shiftId).length
  return `${filled}/${cfg.personsRequired} Personen · ${cfg.durationHours}h`
}

function initials(name: string): string {
  return name.split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase()
}
</script>

<style scoped>
.calendar-grid { grid-area: main; overflow: hidden; min-height: 0; }
.cal-scroll { height: 100%; overflow-y: auto; overflow-x: hidden; padding: 0 16px 16px; }

.cal-header {
  display: grid; grid-template-columns: repeat(7, 1fr); gap: 4px;
  position: sticky; top: 0; z-index: 2;
  background: var(--p-bg); padding: 10px 0 6px;
  border-bottom: 1px solid var(--p-bdr); margin-bottom: 8px;
}
.cal-weekday {
  text-align: center; font-size: 11px; font-weight: 700;
  color: var(--p-txt-subtle); text-transform: uppercase; padding: 4px;
}
.cal-body { display: grid; grid-template-columns: repeat(7, 1fr); gap: 4px; }

.cal-day {
  min-height: 110px; background: var(--p-sur); border: 1px solid var(--p-bdr-subtle);
  border-radius: 8px; padding: 6px; transition: border-color .15s, background .2s;
}
.cal-day:not(.cal-empty):hover { border-color: var(--p-bdr); }
.cal-empty  { background: transparent; border-color: transparent; }
.cal-day.today   { border-color: var(--p-today-bdr); background: var(--p-today-bg); }
.cal-day.weekend { opacity: .75; }
.cal-day:not(.in-month) { opacity: .45; }
.cal-day-num { font-size: 12px; font-weight: 700; color: var(--p-txt-subtle); margin-bottom: 4px; }
.cal-day.today .cal-day-num { color: var(--p-today-txt); }

.cal-shift-row { margin-bottom: 5px; }
.cal-shift-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 2px; }
.cal-shift-label { font-size: 9px; font-weight: 700; text-transform: uppercase; letter-spacing: .04em; }

/* Mini cell progress badge */
.cal-cell-progress {
  font-size: 9px; font-weight: 700; padding: 1px 4px; border-radius: 8px; border: 1px solid transparent;
}
.cal-cell-progress.full    { color: var(--p-success-txt); border-color: var(--p-success); background: var(--p-success-bg); }
.cal-cell-progress.partial { color: var(--p-accent-txt);  border-color: var(--p-accent);  background: var(--p-accent-bg); }
.cal-cell-progress.empty   { color: var(--p-danger-txt);  border-color: var(--p-danger);  background: var(--p-danger-bg); }
.cal-cell-progress.overfull { color: #92400e; border-color: #f59e0b; background: #fffbeb; }
:global(.dark) .cal-cell-progress.overfull { color: #fcd34d; border-color: #f59e0b88; background: #451a0333; }

.cal-persons { display: flex; flex-wrap: wrap; gap: 2px; align-items: center; min-height: 4px; }
.cal-add {
  background: none; border: 1px dashed var(--p-bdr); color: var(--p-txt-subtle);
  border-radius: 50%; width: 18px; height: 18px; font-size: 10px;
  cursor: pointer; display: grid; place-items: center; transition: all .15s; flex-shrink: 0;
}
.cal-add:hover { border-color: var(--p-accent); color: var(--p-accent-txt); }

.ghost { opacity: .3; }
:global(.sortable-fallback) { z-index: 9999 !important; opacity: .85 !important; pointer-events: none !important; }
:global(.sortable-drag)     { opacity: 0 !important; }

.avatar { display: inline-flex; align-items: center; justify-content: center; width: 22px; height: 22px; border-radius: 50%; font-size: 9px; font-weight: 800; color: #fff; flex-shrink: 0; }
.avatar.unavailable { outline: 2px solid var(--p-danger); }
.avatar.preferred   { outline: 2px solid var(--p-success); }
.avatar.overfull    { outline: 2px solid #f59e0b; }
.draggable { cursor: grab; }
.draggable:active { cursor: grabbing; }
</style>
