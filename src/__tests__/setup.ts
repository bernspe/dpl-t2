/**
 * Shared test utilities
 */
import { createApp, defineComponent } from 'vue'
import { createPinia, setActivePinia, getActivePinia } from 'pinia'

/**
 * Creates a minimal Vue app and mounts it so composables that require an
 * active Vue instance (e.g. those using onMounted / computed) work correctly.
 *
 * Reuses the currently active Pinia instance (set via setActivePinia) so that
 * stores initialised *before* this call are visible inside the composable.
 * If no Pinia is active, a fresh one is created.
 */
export function withSetup<T>(fn: () => T): { result: T; unmount: () => void } {
  let result!: T
  const pinia = getActivePinia() ?? createPinia()
  const app = createApp(
    defineComponent({
      setup() {
        result = fn()
        return () => null
      },
    })
  )
  app.use(pinia)
  setActivePinia(pinia)
  const el = document.createElement('div')
  app.mount(el)
  return { result, unmount: () => app.unmount() }
}

/**
 * Returns an ISO date string relative to today (UTC).
 * offset = 0 → today, +7 → next week, -7 → last week.
 * Always stays within the ±56 day window loaded by store.init().
 */
export function relDate(offsetDays: number): string {
  const d = new Date()
  d.setUTCDate(d.getUTCDate() + offsetDays)
  return d.toISOString().slice(0, 10)
}
