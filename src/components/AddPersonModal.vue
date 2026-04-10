<template>
  <Teleport to="body">
    <div class="modal-overlay" @click.self="$emit('close')">
      <dialog open class="modal">
        <h3>Person hinzufügen</h3>
        <label>Name<input v-model="name" placeholder="Max Mustermann" autofocus @keyup.enter="submit" /></label>
        <label>Farbe<input type="color" v-model="color" /></label>
        <div class="modal-actions">
          <button @click="$emit('close')">Abbrechen</button>
          <button class="btn-primary" @click="submit">Hinzufügen</button>
        </div>
      </dialog>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { usePlannerStore } from '../planner.store'

const emit = defineEmits<{ close: [] }>()
const planner = usePlannerStore()
const name  = ref('')
const color = ref('#6366f1')

function submit(): void {
  if (!name.value.trim()) return
  planner.addPerson(name.value.trim(), color.value)
  name.value = ''; emit('close')
}
</script>

<style scoped>
.modal-overlay { position: fixed; inset: 0; background: var(--p-modal-overlay); display: grid; place-items: center; z-index: 100; backdrop-filter: blur(3px); }
.modal { background: var(--p-sur); border: 1px solid var(--p-bdr); border-radius: 14px; padding: 24px; width: 360px; max-width: 95vw; display: flex; flex-direction: column; gap: 14px; }
.modal h3 { font-size: 16px; font-weight: 700; }
.modal label { display: flex; flex-direction: column; gap: 4px; font-size: 12px; color: var(--p-txt-muted); }
.modal input:not([type="color"]) { padding: 8px 12px; background: var(--p-input-bg); border: 1px solid var(--p-bdr); border-radius: 8px; color: var(--p-txt); font-size: 14px; outline: none; width: 100%; }
.modal input:focus { border-color: var(--p-accent); }
.modal input[type="color"] { height: 36px; padding: 2px; border-radius: 8px; cursor: pointer; width: 60px; }
.modal-actions { display: flex; justify-content: flex-end; gap: 8px; }
button { padding: 7px 14px; border-radius: 8px; border: 1px solid var(--p-bdr); background: var(--p-sur-raised); color: var(--p-txt); cursor: pointer; font-size: 13px; }
.btn-primary { background: var(--p-accent); border: none; color: #fff; font-weight: 600; }
.btn-primary:hover { background: var(--p-accent-hover); }
</style>
