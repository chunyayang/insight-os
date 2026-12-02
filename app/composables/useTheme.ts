export type ThemeMode = 'light' | 'dark'

const COOKIE_KEY = 'insight-theme'

/**
 * Nuxt UI controls (inputs, selects, buttons) ease their colors over 150ms while plain
 * surfaces repaint at once, so a theme swap shows them lagging behind the page. Transitions
 * stay off until `.dark` has actually changed on <html> (useHead applies it a few frames
 * after the cookie) and painted, so every element flips together.
 */
function suspendTransitions() {
  const root = document.documentElement
  const style = document.createElement('style')
  style.textContent = '*,*::before,*::after{transition:none!important}'
  document.head.appendChild(style)

  const observer = new MutationObserver(release)
  observer.observe(root, { attributes: true, attributeFilter: ['class'] })
  // A swap to the theme already shown never mutates the class; don't leave transitions off.
  const fallback = setTimeout(release, 500)

  function release() {
    observer.disconnect()
    clearTimeout(fallback)
    requestAnimationFrame(() => requestAnimationFrame(() => style.remove()))
  }
}

/**
 * Dark-mode control. The choice is persisted in a COOKIE (not localStorage) so it is
 * readable during SSR — that's what lets `plugins/theme.ts` stamp the `.dark` class on
 * <html> before first paint, preventing a light-flash (FOUC). Nuxt UI's `--ui-*` tokens
 * key off that same class; `useChartTheme()` reads the same cookie through `isDark`.
 *
 * This is UI state, so it belongs to a composable over a cookie — not the server-data
 * layer (Vue Query) and not a Pinia store (no cross-component coordination needed).
 */
export function useTheme() {
  const mode = useCookie<ThemeMode>(COOKIE_KEY, {
    default: () => 'light',
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 365,
    watch: true,
  })

  const isDark = computed(() => mode.value === 'dark')

  function setTheme(next: ThemeMode) {
    if (import.meta.client) suspendTransitions()
    mode.value = next
  }

  function toggle() {
    setTheme(isDark.value ? 'light' : 'dark')
  }

  return { mode, isDark, setTheme, toggle }
}
