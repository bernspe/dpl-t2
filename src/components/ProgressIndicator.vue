<template>
  <div class="progress-wrap" :title="tooltip">

    <!-- Circle variant -->
    <svg v-if="variant === 'circle'" class="progress-circle" :width="size" :height="size" viewBox="0 0 36 36">
      <circle class="track" cx="18" cy="18" :r="r" fill="none" stroke-width="3.2"/>
      <circle
        class="fill"
        cx="18" cy="18" :r="r" fill="none" stroke-width="3.2"
        :stroke="color"
        stroke-linecap="round"
        :stroke-dasharray="`${pct * circ} ${circ}`"
        stroke-dashoffset="0"
        transform="rotate(-90 18 18)"
      />
      <text x="18" y="18" class="pct-label" dominant-baseline="central" text-anchor="middle">
        {{ pctLabel }}
      </text>
    </svg>

    <!-- Bar variant -->
    <div v-else class="progress-bar-wrap">
      <div class="progress-bar-track">
        <div
          class="progress-bar-fill"
          :style="{ width: `${pct * 100}%`, background: color }"
        />
      </div>
      <span class="bar-label">{{ pctLabel }}</span>
    </div>

  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { ProgressResult } from '../planner.types'

const props = withDefaults(defineProps<{
  progress: ProgressResult
  variant?: 'circle' | 'bar'
  size?: number
  /** Override fill colour; defaults to traffic-light based on ratio */
  fillColor?: string
}>(), {
  variant:  'circle',
  size:     38,
})

const r    = 14.5
const circ = computed(() => 2 * Math.PI * r)
// Guard against NaN/Infinity when no shifts are configured yet
const pct  = computed(() => {
  const r = props.progress.ratio
  return isFinite(r) ? Math.min(r, 1) : 0
})

const pctLabel = computed(() => `${Math.round(pct.value * 100)}%`)

const color = computed(() => {
  if (props.fillColor) return props.fillColor
  const v = pct.value
  if (v >= 1)   return 'var(--p-success)'
  if (v >= 0.7) return 'var(--p-accent)'
  return 'var(--p-danger)'
})

const tooltip = computed(() =>
  `${props.progress.filled} / ${props.progress.required} Slots besetzt` +
  ` · ${props.progress.scheduledHours?.toFixed(1) ?? '0.0'} / ${props.progress.requiredHours?.toFixed(1) ?? '0.0'} h`
)
</script>

<style scoped>
.progress-wrap { display: inline-flex; align-items: center; }

/* ── Circle ── */
.progress-circle { flex-shrink: 0; }
.track { stroke: var(--p-bdr); }
.fill  { transition: stroke-dasharray .4s ease; }
.pct-label {
  font-size: 8px; font-weight: 700;
  fill: var(--p-txt-muted);
}

/* ── Bar ── */
.progress-bar-wrap { display: flex; align-items: center; gap: 6px; min-width: 80px; }
.progress-bar-track {
  flex: 1; height: 5px; border-radius: 3px;
  background: var(--p-bdr);
  overflow: hidden;
}
.progress-bar-fill {
  height: 100%; border-radius: 3px;
  transition: width .4s ease;
}
.bar-label { font-size: 11px; font-weight: 700; color: var(--p-txt-muted); white-space: nowrap; }
</style>
