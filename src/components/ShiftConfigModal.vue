<template>
  <Teleport to="body">
    <div class="modal-overlay" @click.self="$emit('close')">
      <dialog open class="modal config-modal">

        <h3>
          <span class="shift-dot" :style="{ background: shift.color }" />
          {{ shift.name }} — Konfiguration
        </h3>

        <!-- Weekday tabs -->
        <div class="day-tabs">
          <button
            v-for="(label, idx) in DAY_LABELS"
            :key="idx"
            class="day-tab"
            :class="{ active: activeDay === idx, disabled: !draft[idx as WeekdayIndex].enabled }"
            @click="activeDay = idx as WeekdayIndex"
          >{{ label }}</button>
        </div>

        <!-- Active day config -->
        <div class="day-config">
          <label class="toggle-row">
            <span>Dienst aktiv an diesem Tag</span>
            <input type="checkbox" v-model="draft[activeDay].enabled" />
          </label>

          <template v-if="draft[activeDay].enabled">

            <label>
              Personen pro Dienst
              <div class="num-input">
                <button @click="adjustActive('personsRequired', -1)">−</button>
                <input
                  type="number" min="1" step="1"
                  :value="draft[activeDay].personsRequired"
                  @change="setActive('personsRequired', +($event.target as HTMLInputElement).value)"
                />
                <button @click="adjustActive('personsRequired', +1)">+</button>
              </div>
            </label>

            <label>
              Dienstdauer (h)
              <div class="num-input">
                <button @click="adjustActive('durationHours', -0.25)">−</button>
                <input
                  type="number" min="0.25" step="0.25"
                  :value="draft[activeDay].durationHours"
                  @change="setActive('durationHours', +($event.target as HTMLInputElement).value)"
                />
                <button @click="adjustActive('durationHours', +0.25)">+</button>
              </div>
            </label>

            <label>
              Pause (min)
              <div class="num-input">
                <button @click="adjustActive('breakMinutes', -5)">−</button>
                <input
                  type="number" min="0" step="5"
                  :value="draft[activeDay].breakMinutes"
                  @change="setActive('breakMinutes', +($event.target as HTMLInputElement).value)"
                />
                <button @click="adjustActive('breakMinutes', +5)">+</button>
              </div>
            </label>

            <p class="net-hours">
              Netto: {{ netHoursActive }} h/Dienst ·
              {{ (draft[activeDay].personsRequired * +netHoursActive).toFixed(2) }} h gesamt
            </p>

          </template>
        </div>

        <!-- Copy to all days -->
        <button class="btn-sm copy-btn" @click="copyToAll">
          Einstellungen auf alle Tage übertragen
        </button>

        <div class="modal-actions">
          <button @click="$emit('close')">Abbrechen</button>
          <button class="btn-primary" @click="save">Speichern</button>
        </div>
      </dialog>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { ref, reactive, computed } from 'vue'
import type { Shift, ShiftWeekConfig, WeekdayIndex, ShiftDayConfig } from '../planner.types'
import { makeDefaultWeekConfig } from '../planner.types'

const DAY_LABELS = ['Mo','Di','Mi','Do','Fr','Sa','So']

const props = defineProps<{ shift: Shift }>()
const emit  = defineEmits<{
  close: []
  save:  [config: ShiftWeekConfig]
}>()

// Deep-clone into a plain object — reactive() wraps shallowly,
// so we keep each day entry as a plain object and mutate fields in-place.
const draft = reactive<ShiftWeekConfig>(
  JSON.parse(JSON.stringify(props.shift.weekConfig ?? makeDefaultWeekConfig()))
)

const activeDay = ref<WeekdayIndex>(0)

// ── Helpers — always use .value, never pass the ref ──────────────────────────
function adjustActive(key: keyof ShiftDayConfig, delta: number): void {
  const cfg = draft[activeDay.value]
  const min = key === 'personsRequired' ? 1 : key === 'durationHours' ? 0.25 : 0
  // Mutate in-place so Vue tracks the change on the existing object
  ;(cfg as Record<string, number>)[key] =
    +(Math.max(min, +((cfg as Record<string, number>)[key] + delta))).toFixed(2)
}

function setActive(key: keyof ShiftDayConfig, value: number): void {
  const cfg = draft[activeDay.value]
  const min = key === 'personsRequired' ? 1 : key === 'durationHours' ? 0.25 : 0
  if (isNaN(value)) return
  ;(cfg as Record<string, number>)[key] = Math.max(min, value)
}

const netHoursActive = computed(() => {
  const cfg = draft[activeDay.value]
  return (cfg.durationHours - cfg.breakMinutes / 60).toFixed(2)
})

// copyToAll: mutate each field individually so Vue's reactivity is preserved
function copyToAll(): void {
  const src = draft[activeDay.value]
  ;([0,1,2,3,4,5,6] as WeekdayIndex[]).forEach(d => {
    if (d === activeDay.value) return
    draft[d].personsRequired = src.personsRequired
    draft[d].durationHours   = src.durationHours
    draft[d].breakMinutes    = src.breakMinutes
    draft[d].enabled         = src.enabled
  })
}

function save(): void {
  emit('save', JSON.parse(JSON.stringify(draft)))
  emit('close')
}
</script>

<style scoped>
.modal-overlay {
  position: fixed; inset: 0; background: var(--p-modal-overlay);
  display: grid; place-items: center; z-index: 100; backdrop-filter: blur(3px);
}
.modal {
  background: var(--p-sur); border: 1px solid var(--p-bdr); border-radius: 14px;
  padding: 24px; width: 440px; max-width: 95vw;
  display: flex; flex-direction: column; gap: 16px;
}
h3 { font-size: 16px; font-weight: 700; display: flex; align-items: center; gap: 8px; color: var(--p-txt); }
.shift-dot { width: 12px; height: 12px; border-radius: 50%; flex-shrink: 0; }

.day-tabs { display: flex; gap: 4px; flex-wrap: wrap; }
.day-tab {
  padding: 4px 10px; border-radius: 6px; font-size: 12px; font-weight: 600;
  background: var(--p-sur-raised); border: 1px solid var(--p-bdr);
  color: var(--p-txt-muted); cursor: pointer; transition: all .15s;
}
.day-tab.active   { background: var(--p-accent); color: #fff; border-color: var(--p-accent); }
.day-tab.disabled { opacity: .45; }

.day-config { display: flex; flex-direction: column; gap: 12px; }
.day-config label {
  display: flex; justify-content: space-between; align-items: center;
  font-size: 13px; color: var(--p-txt);
}
.toggle-row input[type="checkbox"] {
  width: 18px; height: 18px; cursor: pointer; accent-color: var(--p-accent);
}

.num-input { display: flex; align-items: center; gap: 6px; }
.num-input button {
  width: 26px; height: 26px; border-radius: 6px;
  background: var(--p-sur-raised); border: 1px solid var(--p-bdr);
  color: var(--p-txt); font-size: 16px; cursor: pointer;
  display: grid; place-items: center; transition: background .15s; line-height: 1; flex-shrink: 0;
}
.num-input button:hover { background: var(--p-bdr); }
.num-input input[type="number"] {
  width: 68px; padding: 4px 8px; text-align: center;
  background: var(--p-input-bg); border: 1px solid var(--p-bdr);
  border-radius: 6px; color: var(--p-txt); font-size: 14px; font-weight: 700;
  outline: none;
  /* hide browser spin buttons */
  -moz-appearance: textfield;
}
.num-input input[type="number"]::-webkit-outer-spin-button,
.num-input input[type="number"]::-webkit-inner-spin-button { -webkit-appearance: none; }
.num-input input[type="number"]:focus { border-color: var(--p-accent); }

.net-hours { font-size: 11px; color: var(--p-txt-muted); margin-top: -4px; }

.copy-btn { align-self: flex-start; }
.modal-actions { display: flex; justify-content: flex-end; gap: 8px; }

.btn-sm {
  padding: 5px 12px; border-radius: 6px; background: var(--p-sur-raised);
  border: 1px solid var(--p-bdr); color: var(--p-txt-muted);
  cursor: pointer; font-size: 12px; transition: all .15s;
}
.btn-sm:hover { background: var(--p-bdr); color: var(--p-txt); }
.btn-primary {
  padding: 7px 16px; border-radius: 8px; background: var(--p-accent);
  border: none; color: #fff; font-weight: 600; cursor: pointer;
  font-size: 13px; transition: background .15s;
}
.btn-primary:hover { background: var(--p-accent-hover); }
</style>
