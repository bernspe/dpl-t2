import { ref, computed } from 'vue'
import { defineStore } from 'pinia'
import { useDebounceFn } from '@vueuse/core'
import type { Wish, WishRow, PersonTraits, WishType, TraitKey, DateRange } from './planner.types'
import type { PersistenceAdapter } from './planner.types'
import { localAdapter } from './planner.adapter'

let _adapter: PersistenceAdapter = localAdapter

export const usePersonsStore = defineStore('persons', () => {

  const wishes = ref<Wish[]>([])
  const traits = ref<PersonTraits[]>([])
  const isLoading = ref(false)
  const error     = ref<string | null>(null)

  // Tracks loaded wish ranges to avoid redundant fetches
  const loadedWishRanges = ref<DateRange[]>([])

  function setAdapter(adapter: PersistenceAdapter): void { _adapter = adapter }

  // ── Init (traits only — wishes are windowed) ───────────────────────────────
  async function init(): Promise<void> {
    isLoading.value = true; error.value = null
    try {
      traits.value          = await _adapter.loadTraits()
      wishes.value          = []
      loadedWishRanges.value = []

      // Load the same initial window as planner.store (±8 weeks).
      // For the localAdapter this loads all wishes at once.
      // For remote adapters this is the first eager fetch.
      const today = new Date()
      const from  = offsetDate(today, -56)
      const to    = offsetDate(today, +56)
      await loadWishes({ from, to })
    } catch (e) {
      error.value = e instanceof Error ? e.message : 'Ladefehler'
    } finally {
      isLoading.value = false
    }
  }

  function offsetDate(base: Date, days: number): string {
    const d = new Date(base); d.setDate(d.getDate() + days); return d.toISOString().slice(0, 10)
  }

  // ── Windowed wish loading ──────────────────────────────────────────────────
  function isWishRangeLoaded(range: DateRange): boolean {
    return loadedWishRanges.value.some(r => r.from <= range.from && r.to >= range.to)
  }

  async function loadWishes(range: DateRange): Promise<void> {
    if (isWishRangeLoaded(range)) return
    try {
      const rows = await _adapter.loadWishes(range)
      for (const row of rows) {
        if (!wishes.value.find(w => w.id === row.id)) wishes.value.push(row)
      }
      loadedWishRanges.value.push(range)
    } catch (e) {
      error.value = e instanceof Error ? e.message : 'Ladefehler (Wünsche)'
    }
  }

  // ── Wishes CRUD ────────────────────────────────────────────────────────────
  async function addWish(wish: Omit<Wish, 'id'>): Promise<Wish> {
    const entry: Wish = { ...wish, id: 'w' + Date.now() }
    wishes.value.push(entry)
    try { await _adapter.upsertWish(entry) }
    catch (e) { error.value = e instanceof Error ? e.message : 'Speicherfehler' }
    return entry
  }

  async function removeWish(wishId: string): Promise<void> {
    wishes.value = wishes.value.filter(w => w.id !== wishId)
    try { await _adapter.deleteWish(wishId) }
    catch (e) { error.value = e instanceof Error ? e.message : 'Speicherfehler' }
  }

  function wishesForPerson(personId: string): Wish[] {
    return wishes.value.filter(w => w.personId === personId)
  }

  function wishesForDay(dayIso: string): Wish[] {
    return wishes.value.filter(w => w.dayIso === dayIso)
  }

  function isUnavailable(personId: string, dayIso: string, shiftId?: string): boolean {
    return wishes.value.some(w =>
      w.personId === personId && w.dayIso === dayIso && w.type === 'unavailable' &&
      (w.shiftId === undefined || w.shiftId === shiftId)
    )
  }

  function isPreferred(personId: string, dayIso: string, shiftId?: string): boolean {
    return wishes.value.some(w =>
      w.personId === personId && w.dayIso === dayIso && w.type === 'preferred' &&
      (w.shiftId === undefined || w.shiftId === shiftId)
    )
  }

  // ── Traits CRUD ────────────────────────────────────────────────────────────
  function getTraits(personId: string): PersonTraits {
    return traits.value.find(t => t.personId === personId)
      ?? { personId, skills: [], traits: [] }
  }

  async function setTraits(personId: string, update: Partial<Omit<PersonTraits, 'personId'>>): Promise<void> {
    const idx = traits.value.findIndex(t => t.personId === personId)
    const merged = idx >= 0
      ? { ...traits.value[idx], ...update }
      : { personId, skills: [], traits: [], ...update }
    idx >= 0 ? traits.value.splice(idx, 1, merged) : traits.value.push(merged)
    try { await _adapter.saveTrait(merged) }
    catch (e) { error.value = e instanceof Error ? e.message : 'Speicherfehler' }
  }

  function hasSkill(personId: string, skill: string):    boolean { return getTraits(personId).skills.includes(skill) }
  function hasTrait(personId: string, trait: TraitKey):  boolean { return getTraits(personId).traits.includes(trait) }

  function isEligible(personId: string, dayIso: string, shiftId: string, requiredSkills: string[] = []): boolean {
    if (isUnavailable(personId, dayIso, shiftId)) return false
    if (requiredSkills.length) {
      const ps = getTraits(personId).skills
      if (!requiredSkills.every(s => ps.includes(s))) return false
    }
    return true
  }

  // ── Computed ───────────────────────────────────────────────────────────────
  const wishCountByPerson = computed<Record<string, number>>(() =>
    wishes.value.reduce((acc, w) => { acc[w.personId] = (acc[w.personId] ?? 0) + 1; return acc }, {} as Record<string, number>)
  )

  const unavailableByDay = computed<Record<string, string[]>>(() =>
    wishes.value.filter(w => w.type === 'unavailable').reduce((acc, w) => {
      if (!acc[w.dayIso]) acc[w.dayIso] = []; acc[w.dayIso].push(w.personId); return acc
    }, {} as Record<string, string[]>)
  )

  return {
    wishes, traits, isLoading, error,
    setAdapter,
    init, loadWishes, isWishRangeLoaded,
    addWish, removeWish, wishesForPerson, wishesForDay,
    isUnavailable, isPreferred,
    getTraits, setTraits, hasSkill, hasTrait, isEligible,
    wishCountByPerson, unavailableByDay,
  }
})
