<template>
  <div class="shift-bar">
    <span class="shift-bar-label">Dienste:</span>

    <div class="shift-tags">
      <VueDraggable
        v-model="planner.data.shifts"
        :group="{ name: 'shifts', pull: false, put: false }"
        :animation="150"
        ghost-class="shift-ghost"
        class="shift-tags-inner"
        @end="planner.saveShiftOrder()"
      >
        <span
          v-for="shift in planner.data.shifts"
          :key="shift.id"
          class="shift-tag"
          :style="{ background: shift.color + '22', borderColor: shift.color, color: shift.color }"
        >
          <span class="shift-drag-handle" title="Reihenfolge ändern">⠿</span>
          {{ shift.name }}
          <button
            class="tag-gear"
            :title="`${shift.name} konfigurieren`"
            @click.stop="configuring = shift"
          >⚙</button>
          <button class="tag-del" @click="confirmRemove(shift.id)" title="Dienst löschen">×</button>
        </span>
      </VueDraggable>

      <button class="btn-sm add-shift" @click="showAdd = true">+ Dienst</button>
    </div>

    <!-- Progress indicator next to the label area -->
    <div v-if="progress" class="shift-progress">
      <ProgressIndicator :progress="progress" variant="circle" :size="36" />
      <span class="progress-label">{{ progressLabel }}</span>
    </div>

    <!-- Add Shift Modal -->
    <Teleport to="body">
      <div v-if="showAdd" class="modal-overlay" @click.self="showAdd = false">
        <dialog open class="modal">
          <h3>Dienst hinzufügen</h3>
          <label>Name<input v-model="newName" placeholder="z.B. Frühschicht" autofocus /></label>
          <label>Farbe<input type="color" v-model="newColor" /></label>
          <div class="modal-actions">
            <button @click="showAdd = false">Abbrechen</button>
            <button class="btn-primary" @click="addShift">Hinzufügen</button>
          </div>
        </dialog>
      </div>

      <!-- Shift Config Modal -->
      <ShiftConfigModal
        v-if="configuring"
        :shift="configuring"
        @close="configuring = null"
        @save="onSaveConfig(configuring!.id, $event)"
      />
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { VueDraggable } from 'vue-draggable-plus'
import { usePlannerStore } from '../planner.store'
import type { Shift, ShiftWeekConfig, ProgressResult } from '../planner.types'
import ProgressIndicator from './ProgressIndicator.vue'
import ShiftConfigModal  from './ShiftConfigModal.vue'

defineProps<{
  /** Optional progress result to display next to shifts */
  progress?:      ProgressResult
  /** Human-readable label next to the circle (e.g. "KW 12" or "März") */
  progressLabel?: string
}>()

const planner     = usePlannerStore()
const showAdd     = ref(false)
const newName     = ref('')
const newColor    = ref('#10b981')
const configuring = ref<Shift | null>(null)

function addShift(): void {
  if (!newName.value.trim()) return
  planner.addShift(newName.value.trim(), newColor.value)
  newName.value = ''
  showAdd.value = false
}

function confirmRemove(shiftId: string): void {
  if (confirm('Dienst wirklich löschen?')) planner.removeShift(shiftId)
}

function onSaveConfig(shiftId: string, config: ShiftWeekConfig): void {
  planner.updateShiftConfig(shiftId, config)
  configuring.value = null
}
</script>

<style scoped>
.shift-bar {
  grid-area: shiftbar;
  display: flex; align-items: center; gap: 10px; padding: 8px 20px;
  background: var(--p-sur); border-bottom: 1px solid var(--p-bdr); flex-wrap: wrap;
}
.shift-bar-label {
  color: var(--p-txt-muted); font-size: 12px; text-transform: uppercase; letter-spacing: .05em;
}
.shift-tags { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; flex: 1; }
.shift-tags-inner { display: contents; }
.shift-tag {
  display: flex; align-items: center; gap: 3px; padding: 3px 8px 3px 6px;
  border-radius: 20px; border: 1px solid; font-size: 12px; font-weight: 600;
}
.shift-drag-handle {
  cursor: grab; opacity: .45; font-size: 13px; line-height: 1; padding: 0 1px;
  user-select: none;
}
.shift-drag-handle:hover { opacity: .9; }
.shift-drag-handle:active { cursor: grabbing; }
:global(.shift-ghost) { opacity: .35; }
.tag-gear {
  background: none; border: none; color: inherit; cursor: pointer;
  font-size: 12px; opacity: .6; padding: 0 2px; line-height: 1;
}
.tag-gear:hover { opacity: 1; }
.tag-del {
  background: none; border: none; color: inherit; cursor: pointer;
  font-size: 16px; line-height: 1; opacity: .6; padding: 0;
}
.tag-del:hover { opacity: 1; }

.shift-progress { display: flex; align-items: center; gap: 6px; margin-left: auto; }
.progress-label { font-size: 11px; color: var(--p-txt-muted); white-space: nowrap; }

.btn-sm {
  padding: 5px 12px; border-radius: 6px; background: var(--p-sur-raised);
  border: 1px solid var(--p-bdr); color: var(--p-txt-muted);
  cursor: pointer; font-size: 12px; transition: all .15s;
}
.btn-sm:hover { background: var(--p-bdr); color: var(--p-txt); }
.add-shift { border-style: dashed; }
.btn-primary {
  padding: 7px 16px; border-radius: 8px; background: var(--p-accent);
  border: none; color: #fff; font-weight: 600; cursor: pointer; font-size: 13px;
}
.btn-primary:hover { background: var(--p-accent-hover); }

/* Shared modal styles (teleported) */
.modal-overlay {
  position: fixed; inset: 0; background: var(--p-modal-overlay);
  display: grid; place-items: center; z-index: 100; backdrop-filter: blur(3px);
}
.modal {
  background: var(--p-sur); border: 1px solid var(--p-bdr); border-radius: 14px;
  padding: 24px; width: 360px; max-width: 95vw;
  display: flex; flex-direction: column; gap: 14px;
}
.modal h3 { font-size: 16px; font-weight: 700; }
.modal label { display: flex; flex-direction: column; gap: 4px; font-size: 12px; color: var(--p-txt-muted); }
.modal input:not([type="color"]) {
  padding: 8px 12px; background: var(--p-input-bg); border: 1px solid var(--p-bdr);
  border-radius: 8px; color: var(--p-txt); font-size: 14px; outline: none; width: 100%;
}
.modal input:focus { border-color: var(--p-accent); }
.modal input[type="color"] { height: 36px; padding: 2px; border-radius: 8px; cursor: pointer; width: 60px; }
.modal-actions { display: flex; justify-content: flex-end; gap: 8px; }
</style>
