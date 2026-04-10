<template>
  <div ref="tableRef" class="table-wrapper">
    <div ref="topSentinel" class="scroll-sentinel" aria-hidden="true" />

    <table class="schedule-table">
      <thead>
        <tr>
          <th class="day-col">Tag</th>
          <th
            v-for="shift in planner.shifts"
            :key="shift.id"
            :style="{ borderTop: `3px solid ${shift.color}` }"
          >{{ shift.name }}</th>
        </tr>
      </thead>
      <tbody>
        <template v-for="(day, idx) in scrollDays" :key="day.iso">
          <!-- Week separator with progress -->
          <tr v-if="idx % 7 === 0" class="week-separator">
            <td :colspan="planner.shifts.length + 1" class="week-separator-cell">
              <span>KW {{ weekNumberForDay(day.iso) }} · {{ yearForDay(day.iso) }}</span>
              <ProgressIndicator
                :progress="weekProgress(day.iso)"
                variant="bar"
                class="sep-progress"
              />
            </td>
          </tr>

          <tr :data-iso="day.iso" :class="{ today: day.isToday, weekend: day.isWeekend }">
            <td class="day-cell">
              <span class="day-name">{{ day.weekday }}</span>
              <span class="day-date">{{ day.label }}</span>
            </td>
            <td v-for="shift in planner.shifts" :key="shift.id" class="shift-cell">
              <VueDraggable
                v-model="useCellModel(day.iso, shift.id).value"
                :group="{ name: 'persons', pull: true, put: true }"
                v-bind="DRAG_OPTS"
                class="drop-zone"
                ghost-class="ghost"
              >
                <div
                  v-for="p in useCellModel(day.iso, shift.id).value"
                  :key="p.id"
                  class="person-chip draggable"
                  :class="{
                    unavailable: personsStore.isUnavailable(p.id, day.iso, shift.id),
                    preferred:   personsStore.isPreferred(p.id, day.iso, shift.id),
                    overfull:    planner.cellOverfull(day.iso, shift.id),
                  }"
                  :title="chipTitle(p, day.iso, shift.id)"
                >
                  <span class="avatar" :style="{ background: p.color }">{{ initials(p.name) }}</span>
                  <span class="chip-name">{{ p.name }}</span>
                  <button class="chip-del" @click.stop="planner.removePersonFromCell(day.iso, shift.id, p.id)">×</button>
                </div>
              </VueDraggable>
              <span v-if="planner.cellOverfull(day.iso, shift.id)" class="overfull-badge" title="Mehr Personen als erforderlich">!</span>
              <button class="add-person-btn" @click="$emit('openAssign', day.iso, shift.id)">＋</button>
            </td>
          </tr>
        </template>
      </tbody>
    </table>

    <div ref="bottomSentinel" class="scroll-sentinel" aria-hidden="true" />
  </div>
</template>

<script setup lang="ts">
import { computed, reactive } from 'vue'
import { VueDraggable } from 'vue-draggable-plus'
import { usePlannerStore }  from '../planner.store'
import { usePersonsStore }  from '../persons.store'
import { useInfiniteScroll } from '../composables/useInfiniteScroll'
import { useCellModel, DRAG_OPTS } from '../composables/useCellModel'
import { useWeekProgress }  from '../composables/useProgress'
import { weekNumber, isoDate, getWeekStart } from '../composables/useDateHelpers'
import ProgressIndicator from './ProgressIndicator.vue'
import type { Person } from '../planner.types'

const props = defineProps<{ todayIso: string }>()
defineEmits<{ openAssign: [dayIso: string, shiftId: string] }>()

const planner      = usePlannerStore()
const personsStore = usePersonsStore()

const {
  tableRef, topSentinel, bottomSentinel,
  scrollDays, currentWeek, currentYear, goToToday,
} = useInfiniteScroll(props.todayIso)

defineExpose({ currentWeek, currentYear, goToToday })

// ── Week separator helpers ───────────────────────────────────────────────────
function weekNumberForDay(iso: string): number { return weekNumber(new Date(iso)) }
function yearForDay(iso: string): number       { return new Date(iso).getFullYear() }

// Cache one ComputedRef per week-Monday to avoid re-creating on every render
const _progressCache = reactive<Record<string, ReturnType<typeof useWeekProgress>>>({})
function weekProgress(firstDayIso: string) {
  if (!_progressCache[firstDayIso]) {
    const weekStart = computed(() => new Date(firstDayIso + 'T00:00:00'))
    _progressCache[firstDayIso] = useWeekProgress(weekStart)
  }
  return _progressCache[firstDayIso]
}

// ── Chip helpers ─────────────────────────────────────────────────────────────
function initials(name: string): string {
  return name.split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase()
}

function chipTitle(p: Person, dayIso: string, shiftId: string): string {
  const parts = [p.name]
  if (personsStore.isUnavailable(p.id, dayIso, shiftId)) parts.push('⚠ nicht verfügbar')
  if (personsStore.isPreferred(p.id, dayIso, shiftId))   parts.push('★ bevorzugt')
  const skills = personsStore.getTraits(p.id).skills
  if (skills.length) parts.push(skills.join(', '))
  return parts.join(' · ')
}
</script>

<style scoped>
.table-wrapper { grid-area: main; overflow-y: auto; overflow-x: auto; padding: 0; min-height: 0; }
.scroll-sentinel { height: 1px; }

.schedule-table { width: 100%; border-collapse: collapse; table-layout: fixed; padding: 0 16px 16px; }
.schedule-table th {
  background: var(--p-sur); padding: 10px 12px; text-align: left;
  font-size: 12px; font-weight: 700; text-transform: uppercase;
  letter-spacing: .05em; color: var(--p-txt-muted); white-space: nowrap;
  position: sticky; top: 0; z-index: 2;
}
.day-col { width: 90px; }
.schedule-table td { border-bottom: 1px solid var(--p-bdr-subtle); vertical-align: top; padding: 6px 8px; }
.day-cell { display: flex; flex-direction: column; gap: 2px; padding: 10px 12px; background: var(--p-sur); }
.day-name { font-weight: 700; font-size: 13px; }
.day-date { color: var(--p-txt-muted); font-size: 11px; }
tr.today .day-cell { background: var(--p-today-bg); }
tr.today .day-name { color: var(--p-today-txt); }
tr.weekend { opacity: .75; }
tr.weekend .day-cell { background: var(--p-weekend-bg); }

.week-separator-cell {
  padding: 6px 12px; font-size: 11px; font-weight: 700; text-transform: uppercase;
  letter-spacing: .06em; color: var(--p-txt-muted); background: var(--p-sur-raised);
  border-bottom: 1px solid var(--p-bdr);
  display: flex; align-items: center; justify-content: space-between; gap: 12px;
}
.sep-progress { flex-shrink: 0; min-width: 120px; }

.shift-cell { min-width: 150px; }
.drop-zone { min-height: 36px; display: flex; flex-direction: column; gap: 4px; padding: 4px 0; }
.ghost { opacity: .3; }
:global(.sortable-fallback) { z-index: 9999 !important; opacity: .85 !important; pointer-events: none !important; }
:global(.sortable-drag)     { opacity: 0 !important; }

.person-chip {
  display: flex; align-items: center; gap: 6px; padding: 4px 8px 4px 4px;
  background: var(--p-chip-bg); border: 1px solid var(--p-chip-bdr);
  border-radius: 20px; cursor: grab; user-select: none; transition: all .15s;
}
.person-chip:hover       { border-color: var(--p-chip-hover-bdr); background: var(--p-chip-hover-bg); }
.person-chip.unavailable { border-color: var(--p-unavail-chip-bdr); background: var(--p-unavail-chip-bg); }
.person-chip.preferred   { border-color: var(--p-preferred-chip-bdr); background: var(--p-preferred-chip-bg); }
.chip-name { font-size: 12px; flex: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.chip-del  { background: none; border: none; color: var(--p-txt-muted); cursor: pointer; font-size: 14px; line-height: 1; }
.chip-del:hover { color: var(--p-danger); }
.add-person-btn {
  align-self: flex-start; background: none; border: 1px dashed var(--p-bdr);
  border-radius: 20px; color: var(--p-txt-subtle); cursor: pointer;
  font-size: 12px; padding: 2px 8px; margin-top: 2px; transition: all .15s;
}
.add-person-btn:hover { border-color: var(--p-accent); color: var(--p-accent-txt); }

.avatar { display: inline-flex; align-items: center; justify-content: center; width: 26px; height: 26px; border-radius: 50%; font-size: 10px; font-weight: 800; color: #fff; flex-shrink: 0; }
.draggable:active { cursor: grabbing; }
.person-chip.overfull { border-color: #f59e0b; background: #fffbeb; }
.dark .person-chip.overfull { background: #451a0333; border-color: #f59e0b88; }
.overfull-badge {
  display: inline-flex; align-items: center; justify-content: center;
  width: 16px; height: 16px; border-radius: 50%;
  background: #f59e0b; color: #fff;
  font-size: 10px; font-weight: 900; line-height: 1;
  margin: 2px 0 0 2px; flex-shrink: 0; align-self: flex-start;
}
</style>
