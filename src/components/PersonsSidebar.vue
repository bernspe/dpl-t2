<template>
  <aside class="persons-panel">
    <h3>Personen</h3>
    <VueDraggable
      v-model="planner.data.persons"
      :group="{ name: 'persons', pull: 'clone', put: false }"
      :clone="(p: Person) => ({ ...p })"
      v-bind="DRAG_OPTS"
      class="person-list"
      ghost-class="ghost"
    >
      <div
        v-for="p in planner.persons"
        :key="p.id"
        class="person-item draggable"
        :title="`${p.name} · ${personsStore.getTraits(p.id).skills.join(', ') || 'keine Skills'}`"
      >
        <span class="avatar" :style="{ background: p.color }">{{ initials(p.name) }}</span>
        <div class="person-info">
          <span class="person-name">{{ p.name }}</span>
          <span v-if="personsStore.getTraits(p.id).skills.length" class="person-skills">
            {{ personsStore.getTraits(p.id).skills.join(' · ') }}
          </span>
        </div>
        <span
          v-if="personsStore.wishCountByPerson[p.id]"
          class="wish-badge"
          :title="`${personsStore.wishCountByPerson[p.id]} Wunsch/Wünsche`"
        >{{ personsStore.wishCountByPerson[p.id] }}</span>
      </div>
    </VueDraggable>
  </aside>
</template>

<script setup lang="ts">
import { VueDraggable } from 'vue-draggable-plus'
import { usePlannerStore } from '../planner.store'
import { usePersonsStore } from '../persons.store'
import { DRAG_OPTS }       from '../composables/useCellModel'
import type { Person }     from '../planner.types'

const planner      = usePlannerStore()
const personsStore = usePersonsStore()

function initials(name: string): string {
  return name.split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase()
}
</script>

<style scoped>
.persons-panel {
  grid-area: sidebar; padding: 16px; background: var(--p-sur);
  border-left: 1px solid var(--p-bdr); overflow-y: auto; min-height: 0;
}
.persons-panel h3 {
  font-size: 12px; text-transform: uppercase; letter-spacing: .05em;
  color: var(--p-txt-muted); margin-bottom: 10px;
}
.person-list { display: flex; flex-direction: column; gap: 6px; min-height: 40px; }
.person-item {
  display: flex; align-items: center; gap: 8px; padding: 6px 10px;
  background: var(--p-sur-raised); border: 1px solid var(--p-bdr);
  border-radius: 8px; cursor: grab; user-select: none; font-size: 13px; transition: all .15s;
}
.person-item:hover { border-color: var(--p-accent); }
.person-info { display: flex; flex-direction: column; flex: 1; min-width: 0; }
.person-name { font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.person-skills { font-size: 10px; color: var(--p-txt-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.wish-badge {
  background: var(--p-wish-badge-bg); border: 1px solid var(--p-wish-badge-bdr);
  color: var(--p-wish-badge-txt); border-radius: 10px; font-size: 10px; font-weight: 700;
  padding: 1px 6px; flex-shrink: 0;
}
.avatar {
  display: inline-flex; align-items: center; justify-content: center;
  width: 26px; height: 26px; border-radius: 50%; font-size: 10px;
  font-weight: 800; color: #fff; flex-shrink: 0;
}
.draggable:active { cursor: grabbing; }
.ghost { opacity: .3; }
</style>
