/**
 * useAuth — lightweight auth state composable.
 *
 * Wraps either Supabase Auth or a simple JWT token store.
 * The adapter factory uses this to decide which backend to talk to.
 *
 * Usage:
 *   const { user, isAuthenticated, signIn, signOut } = useAuth()
 */
import { ref, computed, readonly } from 'vue'

export type AuthProvider = 'supabase' | 'drf' | 'local'

export interface AuthUser {
  id:       string
  email:    string
  provider: AuthProvider
}

// Module-level singleton
const _user  = ref<AuthUser | null>(null)
const _token = ref<string | null>(null)    // JWT for DRF; null for Supabase (uses cookie)
const _ready = ref(false)

export function useAuth() {
  const isAuthenticated = computed(() => _user.value !== null)
  const provider        = computed<AuthProvider>(() => _user.value?.provider ?? 'local')

  // ── Supabase ───────────────────────────────────────────────────────────────
  async function initSupabase(supabase: SupabaseLike): Promise<void> {
    const { data: { session } } = await supabase.auth.getSession()
    if (session?.user) {
      _user.value = { id: session.user.id, email: session.user.email!, provider: 'supabase' }
    }
    supabase.auth.onAuthStateChange((_event: string, session: SessionLike | null) => {
      _user.value = session?.user
        ? { id: session.user.id, email: session.user.email!, provider: 'supabase' }
        : null
    })
    _ready.value = true
  }

  // ── DRF JWT ────────────────────────────────────────────────────────────────
  async function initDRF(baseUrl: string): Promise<void> {
    const stored = localStorage.getItem('drf_token')
    if (stored) {
      try {
        // Decode JWT payload (no verification — server validates on each request)
        const payload = JSON.parse(atob(stored.split('.')[1]))
        if (payload.exp * 1000 > Date.now()) {
          _token.value = stored
          _user.value  = { id: payload.user_id, email: payload.email, provider: 'drf' }
        } else {
          localStorage.removeItem('drf_token')
        }
      } catch { /* invalid token — ignore */ }
    }
    _ready.value = true
  }

  async function signInDRF(baseUrl: string, email: string, password: string): Promise<void> {
    const res = await fetch(`${baseUrl}/api/auth/token/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ email, password }),
    })
    if (!res.ok) throw new Error('Anmeldung fehlgeschlagen')
    const { access } = await res.json()
    _token.value = access
    localStorage.setItem('drf_token', access)
    const payload = JSON.parse(atob(access.split('.')[1]))
    _user.value = { id: payload.user_id, email: payload.email, provider: 'drf' }
  }

  function signOut(): void {
    _user.value  = null
    _token.value = null
    localStorage.removeItem('drf_token')
  }

  function getToken(): string | null {
    return _token.value
  }

  return {
    user:            readonly(_user),
    token:           readonly(_token),
    isAuthenticated,
    provider,
    ready:           readonly(_ready),
    initSupabase,
    initDRF,
    signInDRF,
    signOut,
    getToken,
  }
}

// ── Minimal type shims (avoids importing full supabase-js in this file) ───────
interface SupabaseLike {
  auth: {
    getSession(): Promise<{ data: { session: SessionLike | null } }>
    onAuthStateChange(cb: (event: string, session: SessionLike | null) => void): void
  }
}
interface SessionLike {
  user: { id: string; email: string }
}
