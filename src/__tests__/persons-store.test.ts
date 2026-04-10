import { describe, it, expect, beforeEach } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryAdapter } from '../planner.adapter'
import { usePersonsStore } from '../persons.store'
import { MOCK_PERSONS, MOCK_WISHES, MOCK_TRAITS } from '../mock-data'
import { relDate } from './setup'
import type { WishRow } from '../planner.types'

function makeAdapter() {
  return createMemoryAdapter({
    persons: MOCK_PERSONS,
    wishes:  MOCK_WISHES,
    traits:  MOCK_TRAITS,
  })
}

describe('usePersonsStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  // ── init ───────────────────────────────────────────────────────────────────

  it('loads traits on init', async () => {
    const store = usePersonsStore()
    store.setAdapter(makeAdapter())
    await store.init()

    expect(store.traits).toHaveLength(MOCK_TRAITS.length)
  })

  it('loads wishes for initial window on init', async () => {
    const store = usePersonsStore()
    store.setAdapter(makeAdapter())
    await store.init()

    // MOCK_WISHES all fall within ±8 weeks of today
    expect(store.wishes.length).toBeGreaterThan(0)
  })

  // ── addWish / removeWish ───────────────────────────────────────────────────

  it('addWish appends to the list', async () => {
    const store = usePersonsStore()
    store.setAdapter(createMemoryAdapter())
    await store.init()

    const before = store.wishes.length
    await store.addWish({ personId: 'p1', dayIso: relDate(3), type: 'preferred' })

    expect(store.wishes).toHaveLength(before + 1)
  })

  it('removeWish removes the entry', async () => {
    const store = usePersonsStore()
    store.setAdapter(makeAdapter())
    await store.init()

    const wish = store.wishes[0]
    await store.removeWish(wish.id)

    expect(store.wishes.some(w => w.id === wish.id)).toBe(false)
  })

  // ── isUnavailable / isPreferred ────────────────────────────────────────────

  it('isUnavailable returns true for whole-day unavailability', async () => {
    const store = usePersonsStore()
    store.setAdapter(makeAdapter())
    await store.init()

    // p2 has whole-day unavailability on thisWeekDay(1) (Tuesday)
    const unavailWish = store.wishes.find(w => w.personId === 'p2' && w.type === 'unavailable')!
    expect(unavailWish).toBeDefined()
    expect(store.isUnavailable('p2', unavailWish.dayIso)).toBe(true)
  })

  it('isUnavailable returns false on a day with no restriction', async () => {
    const store = usePersonsStore()
    store.setAdapter(createMemoryAdapter({ wishes: [] }))
    await store.init()

    expect(store.isUnavailable('p1', relDate(10))).toBe(false)
  })

  it('isUnavailable matches shift-specific unavailability', async () => {
    const day = relDate(14)
    const wish: WishRow = { id: 'x1', personId: 'p9', dayIso: day, shiftId: 's3', type: 'unavailable' }
    const store = usePersonsStore()
    store.setAdapter(createMemoryAdapter({ wishes: [wish] }))
    await store.init()

    expect(store.isUnavailable('p9', day, 's3')).toBe(true)
    expect(store.isUnavailable('p9', day, 's1')).toBe(false) // other shift — OK
  })

  it('isPreferred returns true for matching preferred wish', async () => {
    const day = relDate(7)
    const wish: WishRow = { id: 'x2', personId: 'p9', dayIso: day, shiftId: 's1', type: 'preferred' }
    const store = usePersonsStore()
    store.setAdapter(createMemoryAdapter({ wishes: [wish] }))
    await store.init()

    expect(store.isPreferred('p9', day, 's1')).toBe(true)
    expect(store.isPreferred('p9', day, 's2')).toBe(false)
  })

  // ── wishesForPerson / wishesForDay ────────────────────────────────────────

  it('wishesForPerson returns only that persons wishes', async () => {
    const store = usePersonsStore()
    store.setAdapter(makeAdapter())
    await store.init()

    const wishes = store.wishesForPerson('p1')
    expect(wishes.every(w => w.personId === 'p1')).toBe(true)
  })

  it('wishesForDay returns wishes for the given day', async () => {
    const day = relDate(5)
    const wish: WishRow = { id: 'x3', personId: 'p1', dayIso: day, type: 'unavailable' }
    const store = usePersonsStore()
    store.setAdapter(createMemoryAdapter({ wishes: [wish] }))
    await store.init()

    const wishes = store.wishesForDay(day)
    expect(wishes).toHaveLength(1)
    expect(wishes[0].personId).toBe('p1')
  })

  // ── traits ─────────────────────────────────────────────────────────────────

  it('getTraits returns empty defaults for unknown person', async () => {
    const store = usePersonsStore()
    store.setAdapter(createMemoryAdapter())
    await store.init()

    const t = store.getTraits('nobody')
    expect(t.skills).toEqual([])
    expect(t.traits).toEqual([])
  })

  it('setTraits persists and merges', async () => {
    const store = usePersonsStore()
    store.setAdapter(createMemoryAdapter({ traits: [] }))
    await store.init()

    await store.setTraits('p9', { skills: ['ICU'], traits: ['senior'] })
    expect(store.getTraits('p9').skills).toContain('ICU')

    await store.setTraits('p9', { skills: ['OR'] })
    expect(store.getTraits('p9').skills).toContain('OR')
  })

  it('hasSkill returns correct result', async () => {
    const store = usePersonsStore()
    store.setAdapter(makeAdapter())
    await store.init()

    // MOCK_TRAITS: p1 has skills ['ICU', 'OR']
    expect(store.hasSkill('p1', 'ICU')).toBe(true)
    expect(store.hasSkill('p1', 'NICU')).toBe(false)
  })

  // ── isEligible ────────────────────────────────────────────────────────────

  it('isEligible returns false when person is unavailable', async () => {
    const day = relDate(10)
    const wish: WishRow = { id: 'e1', personId: 'p1', dayIso: day, type: 'unavailable' }
    const store = usePersonsStore()
    store.setAdapter(createMemoryAdapter({ wishes: [wish] }))
    await store.init()

    expect(store.isEligible('p1', day, 's1')).toBe(false)
  })

  it('isEligible returns false when required skills are missing', async () => {
    const store = usePersonsStore()
    store.setAdapter(createMemoryAdapter({ traits: [{ personId: 'p1', skills: [], traits: [] }] }))
    await store.init()

    expect(store.isEligible('p1', relDate(3), 's1', ['ICU'])).toBe(false)
  })

  it('isEligible returns true when all required skills are present', async () => {
    const store = usePersonsStore()
    store.setAdapter(createMemoryAdapter({
      traits: [{ personId: 'p1', skills: ['ICU', 'OR'], traits: [] }],
    }))
    await store.init()

    expect(store.isEligible('p1', relDate(3), 's1', ['ICU', 'OR'])).toBe(true)
  })

  // ── computed ───────────────────────────────────────────────────────────────

  it('wishCountByPerson counts correctly', async () => {
    const wishes: WishRow[] = [
      { id: 'a', personId: 'p1', dayIso: relDate(1), type: 'preferred' },
      { id: 'b', personId: 'p1', dayIso: relDate(2), type: 'unavailable' },
      { id: 'c', personId: 'p2', dayIso: relDate(1), type: 'preferred' },
    ]
    const store = usePersonsStore()
    store.setAdapter(createMemoryAdapter({ wishes }))
    await store.init()

    expect(store.wishCountByPerson['p1']).toBe(2)
    expect(store.wishCountByPerson['p2']).toBe(1)
  })

  it('unavailableByDay groups person IDs correctly', async () => {
    const day = relDate(3)
    const wishes: WishRow[] = [
      { id: 'a', personId: 'p1', dayIso: day, type: 'unavailable' },
      { id: 'b', personId: 'p2', dayIso: day, type: 'unavailable' },
      { id: 'c', personId: 'p3', dayIso: day, type: 'preferred' }, // not unavailable
    ]
    const store = usePersonsStore()
    store.setAdapter(createMemoryAdapter({ wishes }))
    await store.init()

    expect(store.unavailableByDay[day]).toContain('p1')
    expect(store.unavailableByDay[day]).toContain('p2')
    expect(store.unavailableByDay[day]).not.toContain('p3')
  })
})
