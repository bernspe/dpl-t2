import { ref, computed, watch, onMounted, onUnmounted, nextTick } from 'vue'
import type { Ref } from 'vue'
import { getWeekStart, buildWeekDays, weekNumber, isoDate } from './useDateHelpers.ts'
import type { DayEntry } from '../planner.types.ts'

const CHUNK = 4

export function useInfiniteScroll(todayIso: string) {
  const tableRef       = ref<HTMLElement | null>(null)
  const topSentinel    = ref<HTMLElement | null>(null)
  const bottomSentinel = ref<HTMLElement | null>(null)

  const startOffset = ref<number>(-CHUNK)
  const endOffset   = ref<number>(CHUNK)

  const today = new Date(todayIso)

  // ── Scroll days ─────────────────────────────────────────────────────────────
  const scrollDays = computed<DayEntry[]>(() => {
    const days: DayEntry[] = []
    for (let w = startOffset.value; w <= endOffset.value; w++) {
      days.push(...buildWeekDays(getWeekStart(today, w), todayIso))
    }
    return days
  })

  // ── Visible KW label ─────────────────────────────────────────────────────────
  const visibleWeekOffset = ref(0)
  const currentWeek = computed(() => weekNumber(getWeekStart(today, visibleWeekOffset.value)))
  const currentYear = computed(() => getWeekStart(today, visibleWeekOffset.value).getFullYear())

  function updateVisibleWeek(): void {
    const el = tableRef.value
    if (!el) return
    const top  = el.getBoundingClientRect().top
    const rows = el.querySelectorAll<HTMLElement>('tr[data-iso]')
    for (const row of rows) {
      if (row.getBoundingClientRect().bottom > top + 4) {
        const iso = row.dataset.iso!
        const d   = new Date(iso)
        const mon = new Date(d)
        mon.setDate(d.getDate() - ((d.getDay() || 7) - 1))
        visibleWeekOffset.value = Math.round(
          (mon.getTime() - getWeekStart(today, 0).getTime()) / (7 * 86400000)
        )
        break
      }
    }
  }

  // ── Sentinels ────────────────────────────────────────────────────────────────
  let topObs:    IntersectionObserver | null = null
  let bottomObs: IntersectionObserver | null = null
  let paused = false

  function setup(): void {
    topObs?.disconnect()
    bottomObs?.disconnect()

    topObs = new IntersectionObserver(async (entries) => {
      if (paused || !entries[0].isIntersecting) return
      const el         = tableRef.value
      const prevHeight = el?.scrollHeight ?? 0
      startOffset.value -= CHUNK
      await nextTick()
      if (el) el.scrollTop += el.scrollHeight - prevHeight
      updateVisibleWeek()
    }, { root: tableRef.value, rootMargin: '300px 0px 0px 0px', threshold: 0 })

    bottomObs = new IntersectionObserver(async (entries) => {
      if (paused || !entries[0].isIntersecting) return
      endOffset.value += CHUNK
      await nextTick()
      updateVisibleWeek()
    }, { root: tableRef.value, rootMargin: '0px 0px 300px 0px', threshold: 0 })

    if (topSentinel.value)    topObs.observe(topSentinel.value)
    if (bottomSentinel.value) bottomObs.observe(bottomSentinel.value)
  }

  // ── Scroll to today ──────────────────────────────────────────────────────────
  async function scrollToToday(): Promise<void> {
    await nextTick()
    const row = tableRef.value?.querySelector<HTMLElement>('tr.today')
    if (row && tableRef.value) tableRef.value.scrollTop = row.offsetTop - 48
    updateVisibleWeek()
  }

  async function goToToday(): Promise<void> {
    paused            = true
    startOffset.value = -CHUNK
    endOffset.value   = CHUNK
    await scrollToToday()
    await nextTick()
    paused = false
  }

  // ── Lifecycle ────────────────────────────────────────────────────────────────
  onMounted(async () => {
    setup()
    await scrollToToday()
    tableRef.value?.addEventListener('scroll', updateVisibleWeek, { passive: true })
  })

  onUnmounted(() => {
    topObs?.disconnect()
    bottomObs?.disconnect()
    tableRef.value?.removeEventListener('scroll', updateVisibleWeek)
  })

  return {
    tableRef, topSentinel, bottomSentinel,
    scrollDays,
    currentWeek, currentYear,
    goToToday,
  }
}
