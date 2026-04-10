<template>
  <header class="planner-header">
    <div class="header-left">
      <h1>⚡ Dienstplaner</h1>

      <div class="week-nav">
        <button class="icon-btn" @click="$emit('prev')" :disabled="view === 'table'">‹</button>
        <span class="week-label">
          <slot name="label">{{ label }}</slot>
        </span>
        <button class="icon-btn" @click="$emit('next')" :disabled="view === 'table'">›</button>
        <button class="btn-sm" @click="$emit('today')">Heute</button>
      </div>

      <div class="undo-btns">
        <button
          class="icon-btn"
          :disabled="!canUndo"
          :title="`Rückgängig (Ctrl+Z) · ${historyLength} Schritt(e)`"
          @click="$emit('undo')"
        >↩</button>
        <button
          class="icon-btn"
          :disabled="!canRedo"
          title="Wiederholen (Ctrl+Y)"
          @click="$emit('redo')"
        >↪</button>
      </div>
    </div>

    <div class="header-right">
      <div class="view-toggle">
        <button :class="{ active: view === 'table' }" @click="$emit('update:view', 'table')">
          ☰ Tabelle
        </button>
        <button :class="{ active: view === 'calendar' }" @click="$emit('update:view', 'calendar')">
          📅 Kalender
        </button>
      </div>

      <!-- Save / Load / Error indicator -->
      <span class="save-indicator" :class="indicatorClass" :title="indicatorTitle" aria-live="polite">
        <svg v-if="isLoading" class="spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
          <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/>
        </svg>
        <svg v-else-if="isDirty" class="pulse" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M12 16v-6m0 0-3 3m3-3 3 3"/>
          <path d="M20 16.7A5 5 0 0 0 18 7h-1.26A8 8 0 1 0 4 15.25"/>
        </svg>
        <svg v-else-if="hasError" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <circle cx="12" cy="12" r="10"/>
          <line x1="12" y1="8" x2="12" y2="12"/>
          <line x1="12" y1="16" x2="12.01" y2="16"/>
        </svg>
        <svg v-else viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
          <path d="M20 6 9 17l-5-5"/>
        </svg>
      </span>

      <button class="btn-primary" @click="$emit('addPerson')">+ Person</button>
    </div>
  </header>
</template>

<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  view:          'table' | 'calendar'
  label:         string
  canUndo:       boolean
  canRedo:       boolean
  historyLength: number
  isLoading:     boolean
  isDirty:       boolean
  hasError:      boolean
}>()

defineEmits<{
  'update:view': [v: 'table' | 'calendar']
  prev:      []
  next:      []
  today:     []
  undo:      []
  redo:      []
  addPerson: []
}>()

const indicatorClass = computed(() => ({
  'is-saving': props.isDirty || props.isLoading,
  'is-error':  props.hasError,
  'is-saved':  !props.isDirty && !props.isLoading && !props.hasError,
}))

const indicatorTitle = computed(() => {
  if (props.isLoading) return 'Lade…'
  if (props.hasError)  return 'Fehler'
  if (props.isDirty)   return 'Speichern…'
  return 'Gespeichert'
})
</script>

<style scoped>
.planner-header {
  grid-area: header;
  display: flex; justify-content: space-between; align-items: center;
  padding: 14px 20px; background: var(--p-sur); border-bottom: 1px solid var(--p-bdr);
  gap: 12px; flex-wrap: wrap;
}
.header-left, .header-right { display: flex; align-items: center; gap: 12px; }
h1 { font-size: 18px; font-weight: 700; letter-spacing: -.5px; color: var(--p-txt); }
.week-nav { display: flex; align-items: center; gap: 6px; }
.week-label { font-size: 13px; color: var(--p-txt-subtle); min-width: 140px; text-align: center; }
.undo-btns { display: flex; gap: 4px; }

.icon-btn {
  background: var(--p-sur-raised); border: 1px solid var(--p-bdr); color: var(--p-txt-muted);
  border-radius: 6px; width: 28px; height: 28px; cursor: pointer; font-size: 16px;
  display: grid; place-items: center; transition: all .15s;
}
.icon-btn:hover:not(:disabled) { background: var(--p-bdr); color: var(--p-txt); }
.icon-btn:disabled { opacity: .3; cursor: not-allowed; }

.btn-sm {
  padding: 5px 12px; border-radius: 6px; background: var(--p-sur-raised);
  border: 1px solid var(--p-bdr); color: var(--p-txt-muted);
  cursor: pointer; font-size: 12px; transition: all .15s;
}
.btn-sm:hover { background: var(--p-bdr); color: var(--p-txt); }

.view-toggle { display: flex; background: var(--p-sur-raised); border: 1px solid var(--p-bdr); border-radius: 8px; overflow: hidden; }
.view-toggle button {
  padding: 6px 14px; background: none; border: none; color: var(--p-txt-muted);
  cursor: pointer; font-size: 13px; transition: all .15s; white-space: nowrap;
}
.view-toggle button.active { background: var(--p-accent); color: #fff; }

.btn-primary {
  padding: 7px 16px; border-radius: 8px; background: var(--p-accent); border: none;
  color: #fff; font-weight: 600; cursor: pointer; font-size: 13px; transition: all .15s;
}
.btn-primary:hover { background: var(--p-accent-hover); }

.save-indicator {
  display: grid; place-items: center; width: 28px; height: 28px;
  border-radius: 6px; flex-shrink: 0; transition: color .2s;
  color: var(--p-txt-subtle);
}
.save-indicator svg { width: 16px; height: 16px; }
.save-indicator.is-saving { color: var(--p-accent); }
.save-indicator.is-error  { color: var(--p-danger); }
.save-indicator.is-saved  { color: var(--p-success); }

@keyframes spin  { to { transform: rotate(360deg); } }
@keyframes pulse { 0%,100% { opacity:1; } 50% { opacity:.4; } }
.spin  { animation: spin  .9s linear infinite; }
.pulse { animation: pulse 1.2s ease-in-out infinite; }
</style>
