<template>
  <Teleport to="body">
    <div class="modal-overlay" @click.self="$emit('close')">
      <dialog open class="modal">
        <h3>Person eintragen</h3>
        <p class="modal-sub">{{ target.dayLabel }} · {{ target.shiftName }}</p>

        <div class="person-select-list">
          <div
            v-for="p in planner.persons"
            :key="p.id"
            class="person-select-item"
            :class="{
              'is-unavailable': personsStore.isUnavailable(p.id, target.dayIso, target.shiftId),
              'is-preferred':   personsStore.isPreferred(p.id, target.dayIso, target.shiftId),
            }"
            @click="assign(p)"
          >
            <span class="avatar" :style="{ background: p.color }">{{ initials(p.name) }}</span>
            <span class="select-name">{{ p.name }}</span>
            <span v-if="personsStore.isUnavailable(p.id, target.dayIso, target.shiftId)" class="select-badge unavail">nicht verfügbar</span>
            <span v-else-if="personsStore.isPreferred(p.id, target.dayIso, target.shiftId)" class="select-badge pref">bevorzugt</span>
          </div>
        </div>

        <hr />
        <label>Oder Name eingeben:
          <input v-model="quickName" placeholder="Name…" autofocus @keyup.enter="quickAssign" />
        </label>
        <div class="modal-actions">
          <button @click="$emit('close')">Schließen</button>
          <button class="btn-primary" :disabled="!quickName" @click="quickAssign">Eintragen</button>
        </div>
      </dialog>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { usePlannerStore } from '../planner.store'
import { usePersonsStore } from '../persons.store'
import { useToast }        from '../composables/useToast'
import type { AddPersonTarget, Person } from '../planner.types'

const props = defineProps<{ target: AddPersonTarget }>()
const emit  = defineEmits<{ close: [] }>()

const planner      = usePlannerStore()
const personsStore = usePersonsStore()
const { show: showToast } = useToast()
const quickName    = ref('')

function initials(name: string): string {
  return name.split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase()
}

function assign(p: Person): void {
  // Check overfull BEFORE assigning (assignPerson will push regardless)
  const cfg = planner.getShiftDayConfig(props.target.shiftId, props.target.dayIso)
  const currentCount = planner.getCell(props.target.dayIso, props.target.shiftId).length
  planner.assignPerson(props.target.dayIso, props.target.shiftId, p)
  if (cfg?.enabled && currentCount >= cfg.personsRequired) {
    showToast(
      `⚠ ${props.target.shiftName} am ${props.target.dayLabel} ist überbelegt (${currentCount + 1}/${cfg.personsRequired})`,
      'warning',
      4000
    )
  }
  emit('close')
}

function quickAssign(): void {
  if (!quickName.value.trim()) return
  const name     = quickName.value.trim()
  const existing = planner.persons.find(p => p.name.toLowerCase() === name.toLowerCase())
  if (existing) { assign(existing); return }
  const colors = ['#f43f5e','#f59e0b','#10b981','#3b82f6','#8b5cf6','#ec4899','#14b8a6']
  assign({ id: 'adhoc-' + Date.now(), name, color: colors[Math.floor(Math.random() * colors.length)] })
  quickName.value = ''
}
</script>

<style scoped>
.modal-overlay { position: fixed; inset: 0; background: var(--p-modal-overlay); display: grid; place-items: center; z-index: 100; backdrop-filter: blur(3px); }
.modal { background: var(--p-sur); border: 1px solid var(--p-bdr); border-radius: 14px; padding: 24px; width: 360px; max-width: 95vw; display: flex; flex-direction: column; gap: 14px; }
.modal h3 { font-size: 16px; font-weight: 700; }
.modal-sub { font-size: 13px; color: var(--p-txt-muted); margin-top: -8px; }
.modal label { display: flex; flex-direction: column; gap: 4px; font-size: 12px; color: var(--p-txt-muted); }
.modal input { padding: 8px 12px; background: var(--p-input-bg); border: 1px solid var(--p-bdr); border-radius: 8px; color: var(--p-txt); font-size: 14px; outline: none; width: 100%; }
.modal input:focus { border-color: var(--p-accent); }
.modal-actions { display: flex; justify-content: flex-end; gap: 8px; }
.modal hr { border-color: var(--p-bdr); }
.person-select-list { display: flex; flex-direction: column; gap: 4px; max-height: 220px; overflow-y: auto; }
.person-select-item { display: flex; align-items: center; gap: 8px; padding: 6px 10px; border-radius: 8px; cursor: pointer; transition: background .15s; }
.person-select-item:hover { background: var(--p-sur-raised); }
.person-select-item.is-unavailable { opacity: .55; }
.person-select-item.is-preferred   { background: var(--p-select-preferred-bg); }
.select-name { flex: 1; }
.select-badge { font-size: 10px; font-weight: 700; padding: 1px 6px; border-radius: 10px; border: 1px solid; }
.select-badge.unavail { color: var(--p-danger-txt); border-color: var(--p-unavail-chip-bdr); background: var(--p-danger-bg); }
.select-badge.pref    { color: var(--p-success-txt); border-color: var(--p-preferred-chip-bdr); background: var(--p-success-bg); }
.avatar { display: inline-flex; align-items: center; justify-content: center; width: 26px; height: 26px; border-radius: 50%; font-size: 10px; font-weight: 800; color: #fff; flex-shrink: 0; }
.btn-primary { padding: 7px 16px; border-radius: 8px; background: var(--p-accent); border: none; color: #fff; font-weight: 600; cursor: pointer; font-size: 13px; }
.btn-primary:disabled { opacity: .4; cursor: not-allowed; }
</style>
