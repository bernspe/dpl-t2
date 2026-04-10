# ShiftPlanner — Setup & Architektur

## Installation

```bash
npm install pinia @vueuse/core vue-draggable-plus
```

Optional (empfohlen für Nuxt):
```bash
npm install @nuxtjs/color-mode @nuxt/ui
```

---

## Dateistruktur

```
src/
├── ShiftPlanner.vue              ← Root (170 Zeilen, nur Orchestrierung)
│
├── planner.types.ts              ← Alle Interfaces & Typen
├── planner.store.ts              ← Pinia: Shifts, Persons, Assignments, Undo
├── persons.store.ts              ← Pinia: Wünsche, Merkmale, Eligibility
├── planner.adapter.ts            ← localStorage ↔ REST, austauschbar
│
├── composables/
│   ├── useDateHelpers.ts         ← isoDate, getWeekStart, buildDays…
│   ├── useCellModel.ts           ← WritableComputedRef + DRAG_OPTS
│   ├── useInfiniteScroll.ts      ← Sentinels, scrollToToday, KW-Label
│   └── useProgress.ts            ← Fortschrittsberechnung Woche/Monat
│
└── components/
    ├── PlannerHeader.vue         ← Navigation, KW/Monat, Undo/Redo, Save-Icon
    ├── ShiftBar.vue              ← Dienst-Chips + ⚙ Zahnrad + Fortschrittskreis
    ├── ShiftConfigModal.vue      ← Dienst-Parameter pro Wochentag
    ├── TableView.vue             ← Infinite-Scroll-Tabelle
    ├── CalendarView.vue          ← Monatskalender mit sticky Header
    ├── PersonsSidebar.vue        ← Drag-Quelle
    ├── ProgressIndicator.vue     ← Circle & Bar Varianten
    ├── AssignPersonModal.vue     ← Person in Zelle eintragen
    └── AddPersonModal.vue        ← Person anlegen
```

---

## Nuxt-Integration

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  modules: ['@nuxtjs/color-mode', '@nuxt/ui', '@pinia/nuxt'],
  colorMode: { classSuffix: '' }  // setzt .dark statt .dark-mode
})
```

```vue
<!-- pages/planner.vue -->
<template>
  <ShiftPlanner />
</template>
```

---

## Dienst-Konfiguration (ShiftWeekConfig)

Jeder Dienst hat eine `weekConfig` mit 7 Einträgen (Mo–So):

```ts
interface ShiftDayConfig {
  personsRequired: number   // Personen/Dienst (default 1)
  durationHours:   number   // Dienstdauer in h (default 8)
  breakMinutes:    number   // Pause in min (default 30)
  enabled:         boolean  // Dienst an diesem Tag aktiv
}
```

Konfiguration per ⚙-Symbol auf dem Dienst-Chip.

---

## Persistenz — Adapter tauschen

```ts
// planner.adapter.ts — automatisch per env:
const adapter = import.meta.env.PROD
  ? createApiAdapter(import.meta.env.VITE_API_BASE_URL)
  : localAdapter
```

REST-Endpunkte:
- `GET  /api/planner`       → `PlannerData`
- `PUT  /api/planner`       → `PlannerData`
- `GET  /api/person-meta`   → `{ wishes, traits }`
- `PUT  /api/person-meta`   → `{ wishes, traits }`

---

## Fortschrittsberechnung

```ts
// Woche
const progress = useWeekProgress(computed(() => mondayDate))

// Monat
const progress = useMonthProgress(computed(() => firstOfMonth))

// Ergebnis
interface ProgressResult {
  required:       number   // Pflicht-Slots gesamt
  filled:         number   // Besetzte Slots
  ratio:          number   // 0–1
  scheduledHours: number   // Geplante Stunden
  requiredHours:  number   // Soll-Stunden
}
```

---

## Dark / Light Mode

CSS Custom Properties auf `:root` (light) und `.dark` (dark).
NuxtUI setzt `.dark` automatisch auf `<html>`.
Keine eigene Toggle-Logik in der Komponente nötig.

---

## Tests ausführen

```bash
npx vitest run
```

Config: `vitest.config.ts` im Projektstamm (siehe ShiftPlanner.spec.ts).
