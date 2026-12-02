# Theme ownership: `useTheme()` owns `.dark`, not `@nuxtjs/color-mode`

> **Status:** Settled 2026-12-02. The transition fix is measured. The reason for keeping
> `@nuxtjs/color-mode` off is **partly reconstructed**: see *What is on record and what isn't*.

## Decision

- `nuxt.config.ts` sets `ui: { colorMode: false }`, so Nuxt UI does not install `@nuxtjs/color-mode`.
- `useTheme()` (`app/composables/useTheme.ts`) owns the theme. The choice lives in the
  `insight-theme` cookie, and `plugins/theme.ts` binds `.dark` on `<html>` from it through
  `useHead`, on the server and the client alike.
- `useTheme().setTheme()` turns CSS transitions off for the duration of a swap, because disabling
  the module also disabled the module's own version of that.

## What disabling the module costs: `disableTransition`

When `colorMode` is on, `@nuxt/ui` configures `@nuxtjs/color-mode` with
`disableTransition: true` (`node_modules/@nuxt/ui/dist/module.mjs`). That suppresses transitions
while the class changes. Without it, Nuxt UI's inputs, selects and buttons, which carry
`transition-colors` (150ms), ease into the new theme while plain surfaces repaint at once. The
controls visibly lag the page. This is why the Nuxt and Nuxt UI sites don't show the lag and this
app did.

### How `useTheme` restores it

`setTheme()` appends a `<style>` that sets `transition: none !important` on every element, then
removes it two animation frames after `.dark` actually changes on `<html>`. A `MutationObserver`
on the class attribute detects the change. A 500ms timeout releases the style if the class never
changes, for example when setting the theme that is already shown.

- **Rejected: remove after a fixed two frames.** `useHead` applies the class a few frames after the
  cookie changes. Measured in the dev server, the class landed on frame 3, the style was already
  gone, and the controls interpolated through frames 3–8. Waiting on the mutation removes the guess.
- **Verified** by sampling computed colors on 12 consecutive frames after a toggle. Before the fix
  the controls showed intermediate values. After it there are exactly two states, old and new, and
  controls and page switch on the same frame.
- It does not touch `animation`, so it doesn't override Nuxt UI's reduced-motion fallbacks (see
  `stack-conventions` → *Accessibility*).

## Why the module stays off

### What is on record and what isn't

- **On record:** `nuxt-ui-migration.md` (PR 1, #26) gives one reason: the module "defaults to
  localStorage, which the spec forbids". The spec (`spec.md`, *Theme System & Dark Mode*) requires
  the preference "stored in a cookie (`useCookie`)" to prevent a light-flash during SSR.
- **Checked 2026-12-02, and it weakens that reason:** `@nuxtjs/color-mode` 4.1.0 accepts
  `storage: 'cookie'`, and it injects an inline `<head>` script that sets the class before first
  paint. Neither the localStorage default nor the flash is, by itself, a reason to turn it off.
- **Not recorded anywhere:** whether the module was evaluated with `storage: 'cookie'`, and if so
  what ruled it out.

### Reasons that hold today

These are reconstructed, not recovered from the original decision.

- **The spec names the mechanism.** It specifies `useCookie`, not only "a cookie". This is a
  spec-level choice, and changing it is a spec change.
- **One owner, already in place.** `isDark`, from one cookie read through `useCookie`, drives
  `.dark`, the chart hex colors in `useChartTheme()` and the toggle's icon, and the server reads
  it to render all three. Nuxt UI's components read only the `.dark` class, so nothing in the app
  needs the module, and adding it would make two writers of `.dark`.
- **The inline script sets the class, not Vue state.** It fixes CSS before paint. Anything Vue
  renders from the theme (chart colors, the icon) still needs the preference during SSR to avoid a
  hydration mismatch. Whether `$colorMode.value` is correct during SSR with `storage: 'cookie'`
  has **not been checked**. If it is, this reason falls away.

### Open: a *System* theme

`spec.md` §4 (Settings → Appearance) lists `Light` / `Dark` / `System`. `useTheme` supports only
`light` and `dark`. The server cannot know a *System* preference from a cookie alone, and
following `prefers-color-scheme` before paint is exactly what the module's inline script does.
**Revisit this decision when *System* is built** (#170). Re-enabling the module with
`storage: 'cookie'`, and dropping the transition patch along with `useTheme`'s class handling,
may then be cheaper than reproducing the script by hand.
