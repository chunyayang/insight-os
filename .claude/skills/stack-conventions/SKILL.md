---
name: stack-conventions
description: Project conventions and integration gotchas for the Insight OS AI Analytics Platform — Nuxt 4 + TypeScript + Nuxt UI 4 + Tailwind CSS v4 + Pinia + TanStack Vue Query + Apache ECharts (vue-echarts) + @nuxtjs/i18n, with EN/zh-TW i18n and Admin/Analyst/Viewer roles. ALWAYS consult this skill before writing, reviewing, or refactoring ANY code in this project — scaffolding pages or components, configuring nuxt.config, styling and design tokens, dark mode, fetching data or creating stores, adding UI strings, permissions checks, or building charts. Also use it when debugging styling conflicts, SSR hydration issues, or dark-mode flashes.
---

# Insight OS — Stack Conventions

Conventions for the AI Analytics Platform codebase. When these rules conflict with a generic best practice, these rules win. Verify exact package versions against package.json before installing anything new.

## Project structure (Nuxt 4)

Nuxt 4 uses the `app/` source directory. Keep this layout:

```text
app/
├── app.config.ts              # Nuxt UI colors — the ONLY place the palette is declared
├── assets/css/main.css        # Tailwind + Nuxt UI entry (the whole CSS surface)
├── components/
│   ├── charts/                # Chart wrappers only
│   ├── common/                # Shared UI (PageHeader, DataTable, ...)
│   └── <module>/              # Feature components (dashboard/, analytics/, ...)
├── composables/
│   ├── queries/               # All Vue Query composables (useRevenueQuery, ...)
│   ├── useAuth.ts             # Sign-out and role switch, with their teardown
│   ├── useCan.ts              # Permission check
│   ├── useChartTheme.ts       # Chart colors (hex, SSR-safe — see Charts)
│   ├── useNotify.ts           # Toasts, wrapping Nuxt UI's useToast()
│   ├── useRouteFilters.ts     # URL filters and page memory, through the route→filters registry
│   └── useTheme.ts            # Dark mode
├── layouts/default.vue        # Sidebar + topbar shell
├── middleware/auth.global.ts  # Route guards (auth + role) — global: applies to every route by default
├── pages/                     # File-based routes mirroring the sidebar IA
├── stores/                    # Pinia (auth, ui, filterMemory)
└── types/                     # Shared TS types, incl. API response types
i18n/locales/en.json, zh-TW.json
server/api/                    # Mock API endpoints (Nitro)
```

Rules:
- Pages are thin: composition of feature components + queries. No business logic in pages.
- **A tab with a view of its own is a nested route** (`spec.md` §2, *Tabs*). The parent `pages/<module>.vue` renders what its tabs share (e.g. Analytics' controls bar) and a `<NuxtPage />`; each tab is `pages/<module>/<tab>.vue`. A detail view is a tab beside its list, never inside it. Customers is `pages/customers.vue`, which holds only the tab bar, with `customers/list.vue`, `customers/segments.vue` and `customers/[id].vue` (+ `[id]/<tab>.vue`) as its tabs. The list's params sit on `/customers/list`, so the profile inherits none of them, and its *Profile* tab shows only while a record is open. A tab that only filters one list is a param, not a route.
- `<script setup lang="ts">` everywhere. Composables are `useX`. One component per file, PascalCase.

## Nuxt UI + Tailwind + design tokens

- Use `@nuxt/ui` (MIT; Nuxt UI Pro is merged into it, so `Dashboard*`, `Chat*`, `AuthForm`, `Stepper`, `Timeline`, `PricingTable` etc. are all available). It registers the Tailwind Vite plugin itself — do **not** also add `@tailwindcss/vite`.
- **The palette is declared in exactly one place:** `app/app.config.ts`.

  ```ts
  export default defineAppConfig({
    ui: { colors: { primary: 'emerald', neutral: 'slate', secondary: 'violet' } },
  })
  ```

  Nuxt UI generates the full 50–950 ramps and every `--ui-*` alias from that. There is no separate `tokens.css` and no custom token vocabulary — one was retired deliberately (see the migration doc) because maintaining a private parallel set guarantees drift from what Nuxt UI's own components use.
- **Semantic colors as text use a derived shade, `--ink-*`, the one exception to "no custom vocabulary".** The `--ui-*` semantic colors stay at Nuxt UI's bright 500 (light) and 400 (dark) steps for fills, tints, rings and indicators, but as text a 500 is too light on white (emerald-500 is 2.5:1). `main.css` defines `--ink-primary`, `--ink-success`, … as each color mixed 60% toward `--ui-text-highlighted`, and points Tailwind's `--text-color-*` at them: `text-*` reads that namespace before `--color-*`, so every `text-primary`, ours and Nuxt UI's, gets the ink while `bg-primary` keeps the bright fill. Because it mixes toward the highlighted text color, it darkens in light mode and lightens in dark mode on its own. One exception: mixed toward dark text, red turns brown, so light mode sets `--ink-error` to `error-700` (dark mode keeps the mix). In plain CSS, write `var(--ink-primary)` for colored text, never `var(--ui-primary)`.
- **Fills under white text are the exception:** a bright 500 can't carry a white label. The solid primary button is `primary-600` in light mode (`app.config.ts`), chosen for brightness at 3.65:1, under AA for small text. Prefer a tint with an ink label (the sidebar's active link, the revenue tabs' active pill) over a solid fill for anything that isn't a primary action.
- **Warning badge text is `warning-600`, not the ink:** mixed toward dark text, yellow turns brown, so soft and subtle warning badges keep the hue at the 600 step (`app.config.ts`). That is 2.74:1 on its tint in light mode, an accepted exception; `warning-700` (4.60:1) is the step that passes if it ever needs to.
- **When you need a color, use a Nuxt UI semantic token or a Tailwind utility.** Never a raw hex, and never a Tailwind palette color (`bg-emerald-500` ✗ — it hardcodes the brand and ignores dark mode).
  - Surfaces: `--ui-bg`, `--ui-bg-muted`, `--ui-bg-elevated`, `--ui-bg-accented`
  - Text: `--ui-text-highlighted`, `--ui-text`, `--ui-text-toned`, `--ui-text-muted`, `--ui-text-dimmed`
    - **Anything a person reads** (captions, timestamps, emails, group labels) is at least `--ui-text-muted`. `--ui-text-dimmed` fails AA in both themes (2.6:1 light, 3.7:1 dark): keep it for placeholders and disabled or decorative text.
    - **On a `--ui-bg-elevated` surface**, `--ui-text-muted` drops to 4.35:1. Use `--ui-text-toned` there. Nuxt UI's own defaults hit this in two places, overridden in this repo: the neutral `UAvatar`'s initials (in `app.config.ts`) and inactive pill `UTabs` labels (the `ui` prop in `RevenueTrend.vue`). Check any new pill tabs or neutral chips the same way.
  - Borders: `--ui-border`, `--ui-border-muted`, `--ui-border-accented`
  - Semantic: `--ui-primary`, `--ui-success`, `--ui-info`, `--ui-warning`, `--ui-error`
  - Steps within a ramp when you need one: `--ui-color-primary-600`, `--ui-color-error-50`, …
- **Typography, radii and elevation come from Tailwind, not Nuxt UI.** Nuxt UI adds only `--ui-radius`, `--ui-container` and `--ui-header-height` on top of color. Use Tailwind's `--font-sans`, `--radius-sm/md/lg/xl`, `--shadow-sm/md/lg` (or the matching utilities). Fonts are the system stack — if a webfont is ever wanted, add `@nuxt/fonts` deliberately; do not declare a `--font-sans` naming fonts nothing loads.
- Dark mode: `.dark` on `<html>`, owned by our cookie-based `useTheme()`. Set `ui: { colorMode: false }` in nuxt.config so `@nuxtjs/color-mode` does not take over (it defaults to localStorage, which is not SSR-readable and reintroduces the light-flash). `@import '@nuxt/ui'` in `main.css` already registers the `dark:` variant on `.dark` — do not also declare `@custom-variant dark (&:where(.dark, .dark *));`, it's redundant. `--ui-*` re-declares itself under `.dark`, so component CSS is written once.
- Prefer Nuxt UI components over custom ones: `UTable`, `UCard`, `USelect`, `UTabs`, `UDrawer`, `UModal`, `UBadge`, `USkeleton`, `UDropdownMenu`, `UEmpty`, `UAlert`, `UStepper`, `UTimeline`. Build custom only when there is no equivalent, and put it in `components/common/`.
- Restyle components through the `ui` prop or `app.config.ts` slot overrides — Nuxt UI exposes every internal slot by name. `:deep()` is a last resort.
- Toasts go through `useNotify()` (`app/composables/useNotify.ts`), which wraps Nuxt UI's `useToast()`. Never reach for `nuxt.vueApp.config.globalProperties`.

## Dark mode

- Single source of truth: `.dark` class on `<html>`, managed by `useTheme()`.
- Persist the choice in a **cookie** (via `useCookie`), not localStorage — cookies are readable during SSR, which prevents the light-flash on first paint.
- `colorMode: false` also drops the `disableTransition` that Nuxt UI sets on `@nuxtjs/color-mode`, so `useTheme().setTheme()` turns transitions off for the swap itself. Without it, Nuxt UI's inputs and buttons ease into the new theme behind the page. Change theme only through `setTheme()`/`toggle()`. Rationale, and when to revisit: [`.claude/doc/theme-ownership.md`](../../doc/theme-ownership.md).
- Charts must react to theme changes (see Charts section).

## State management: Pinia vs Vue Query

Hard boundary — violating it is the most common review rejection:

- **Vue Query owns all server data.** Anything fetched from an API lives in query cache, never copied into Pinia.
- **Pinia owns client/UI state only**: auth session + current role, locale, theme, sidebar collapsed, page memory and the AI conversation (both below). Never a page's *live* filter value — the URL holds that, and page memory is only a fallback — and never a setting: the *session defaults* filters fall back to (the default operating market, the presentation currency) are server data, read from the org and user settings queries.
- **Data-scope filters live in the URL, per page — not in Pinia.** Each page reads and writes its own query params (`market`, `segment`, `status`, `range`, …), so a filter set on one page never re-scopes another. Which controls earn a param, what a page restores, and why `/` never carries `?market=` are product behaviour: `/product-spec` → `spec.md` §2 (*State Management Boundary*).
  - **One route→filters registry** declares which params each route accepts and, per param, its default (fixed, or a session default from Settings) and whether the page remembers it. A param is declared on the route whose content its control scopes, and child routes inherit their parent's: Analytics' controls-bar params sit on `/analytics`, each tab's table params on the tab. Reading, writing, restoring, redirecting and building links all go through it — never a composable or a route list per filter. The registry is `app/constants/routeFilters.ts`, its logic is pure in `app/utils/filterRegistry.ts` (tested against a test-only registry), and components read and write through `useRouteFilters('<route>')`; the vocabulary is `market`, `segment`, `status`, `channel`, `category`, `range`, `q`, `page`, `sort`/`order`.
  - **Resolve the whole URL, not param by param.** A URL carrying none of the page's params restores the page's memory; a URL carrying any of them is the whole scope — memory is not read, and each param it leaves out takes its default. Filling a partial URL's gaps from memory would break shared links, which leave out params at their fixed defaults (`spec.md` §2). Whatever comes from memory or a default is written into the URL with `replace`, so the address bar always states what the page shows.
  - **Page memory is one Pinia store, `useFilterMemoryStore` (`app/stores/filterMemory.ts`), holding a map keyed by route pattern and owned by the registry.** Client state lives in Pinia unless it belongs in the URL or the query cache, so memory has no container of its own; rationale: [`.claude/doc/filter-memory-in-pinia.md`](../../doc/filter-memory-in-pinia.md). Only the registry touches it: stores are auto-imported, so no import rule can catch a page reading it, and the review check is that `useFilterMemoryStore` appears in its own file and `composables/useRouteFilters.ts`, and nowhere else. It records whatever the page last showed, links included, skips params the registry marks unremembered (`page`, which restarts at 1), and also holds each parent's last tab. That is a tab, never a record: where it was a detail view, memory holds the list the view opens from, so a bare `/customers` returns to `/customers/list` rather than to a profile whose customer may be gone. It is keyed by pattern, not record — `/customers/:id/orders` remembers one sort for every customer — and is cleared on sign-out and on a role switch (*Session teardown*, below).
  - **Every URL param follows four rules:**
    - **Omit only fixed defaults** — `/customers/list?market=JP`, never `/customers/list?market=JP&segment=all&page=1`. A value drawn from Settings is always written, even when it equals the session default: a bare link would otherwise be filled in by the recipient's settings, so a shared `/customers/list` would open on their market, not the sender's.
    - **`push` for choices, `replace` for refinements** — picking a market is a decision the back button should undo; a debounced search box must not leave a history entry per keystroke, and neither may a restore.
    - **Validate on read** — the query string is user input; an unknown value is discarded and resolution carries on as if the param were absent. It never reaches a query key or the wire.
    - **The URL is the only live value** — memory is a fallback read only while the URL is bare, and the session defaults come from the settings queries.
  - **Only handoff links carry params to another page** — a link in the page's content that hands the question on (an AI answer's *Open in Analytics →*), carrying only the params its target route accepts. A handoff may carry a subject rather than a filter — *Ask AI why →* opens `/ai-assistant/chat?anomaly=<id>` — and such a param is read once, never remembered or restored; `/ai-assistant` accepts no `?market=`. Sidebar and top-bar links carry none, and no filter control lives in the chrome (`spec.md` §2). A page reached from the sidebar restores its own memory; nothing arrives from the page the user left.
  - **AI answers link out through the registry, never by URL.** The AI response names a route and params; the client builds the link through the registry, which drops an unknown route, a param the target doesn't accept, or an invalid value, and skips a route the role can't open (`useCan()`). Never render an `href` taken from model output — the model reads ingested third-party text that could steer it toward an external link (`spec.md` §4.4).
  - **Tabs go through the registry too.** A parent route reached without a tab redirects (`replace`) to its remembered tab, else its first, keeping the URL's params. A tab link carries the parent's current params plus the target tab's remembered ones, so a tab switch (`push`) is always a complete URL and whole-URL resolution needs no exception; it is not a cross-page carry, since the shared controls are on screen on both sides.
  - **Not yet in the code:** the Customer List (`/customers/list`) is the only route on the registry. Analytics' `?currency=` is declared when the Analytics module builds its selector; `/customers/segments` and the profile routes join when the Customers module builds them. Handoff links, tab links and the remembered-tab redirect are #176 — until then `/customers` has no tab bar and redirects to `/customers/list` unconditionally. A new data-scope filter is declared in the registry from the start.
- **Display currency is *not* a data-scope filter, but it is URL-backed wherever a page has a currency selector** (`?currency=`). It is view state on a page-level control, so the registry treats it like any other param that page accepts: from the URL, from the page's memory when the URL is bare, or else the organization's presentation currency — always written into the URL. It never enters an API request or a query key — payloads carry every currency, so a switch is a client-side key switch with no refetch. A page with no selector accepts no `?currency=`. Which pages have a selector, and what renders on those that don't, is product behaviour: `/product-spec` → `currency-model.md` (§3).
- **The AI chat's conversation is one Pinia store, `useAiConversationStore` (`app/stores/aiConversation.ts`),** kept for the session and cleared with page memory on sign-out and on a role switch (`spec.md` §4.4; *Session teardown*, below). It is not query cache: the server keeps no copy, so there is nothing to refetch or invalidate. The client's copy is the only one, and it goes back to the server as `history` on every turn. Each turn is a mutation whose answer is appended to it. It is client state, so it is Pinia, like page memory. *New chat* and arriving through `?anomaly=` replace it; a reload loses it.
- **Session teardown is `useAuth()`'s** (`app/composables/useAuth.ts`). Components call its `signOut()` and `switchRole()`, never the auth store's, which only rewrite the session cookies. Rationale: [`.claude/doc/session-teardown.md`](../../doc/session-teardown.md).
  - **Sign-out loads `/login` as a new page** (`navigateTo('/login', { external: true })`). That empties the query cache, Pinia and every `useState` by construction, so no list of things to clear exists and none can go stale. Don't replace it with an in-app `queryClient.clear()`.
  - **A role switch keeps the page.** It resets every query except the org and user settings (`resetQueries`, so the page on screen refetches), re-runs the route guard, and clears page memory, as it will the AI conversation once that exists (AI Assistant). A setup store has no built-in `$reset`, so each of those stores exposes its own `reset()` action and `switchRole` calls it — page memory's through `useFilterMemoryReset()`, so the store's name stays inside the registry. Settings belong to the user and organization, not the role, so they stay.
  - Never `removeQueries` or `clear()` with a page mounted: its observers keep showing the removed entries' data and never refetch.
- Query conventions:
  - Every query lives in `composables/queries/`, one file per domain.
  - Use a query-key factory per domain: `revenueKeys.byMarket(market, range)` — never inline array keys in components.
  - **`queryFn` reads its params from the `queryKey` it is given, never from refs or stores** (`queryFn: ({ queryKey: [, , market, range] }) => …`). A fetch can run for an entry the refs have moved off, such as a refetch of an inactive entry. Read from live state, it would send today's params and file the answer under the old key. Reading from the key also means the key states the whole request: a param can't reach the wire without going into the key. A request scoped by something outside the key, like the user behind the auth token, needs that thing in the key too.
  - Page filters flow into queries as reactive refs read from the URL, already resolved through memory and defaults, so changing a filter changes the query key and refetches. A page with no control for a param reads its session default from the settings query directly.
  - Default `staleTime` 60s for analytics data. The org and user settings queries take `Infinity`: they change rarely, and only through a save that writes the cache, so a background refetch has nothing to find. Another session's change shows on the next page load.
  - A mutation whose response is the whole resource writes it into the cache: `cancelQueries` on the key factory branch first, since a read in flight was sent before the save and would land the old value after it, then `setQueryData` on the exact key. No refetch: on a deployment with several instances, a read right after a write can reach one that hasn't seen it. A mutation that returns less, or changes data other queries derive from, invalidates the relevant key factory branch instead.
  - A setting is read where it's used: `const { presentationCurrency } = useOrgSettingsQuery()`, `const { defaultMarket } = useUserSettingsQuery()`. Each settings query returns the query plus every setting resolved with its fallback, so no caller reads `data` or handles an unset value. A query composable returns derived values only for this: a fallback that belongs to the query.
  - Only the session settings queries (org and user, in `layouts/default.vue`) are fetched during SSR, through `onServerPrefetch` + `suspense()`, and reach the client in the payload, so the first render already holds the session defaults. Page data fetches on the client: prefetching it would hold the HTML for its slowest request.
  - The layout is the only place that prefetches and waits on the settings queries, and renders no page until both have settled (a failure settles too, leaving the fallbacks). Any component may call them: with `staleTime: Infinity` the call reads the cache, and `retryOnMount: false` keeps a component mounting after a failure from restarting the load, which would set it pending and hide the page again. They retry once, not the client default of three, so a failing load holds the page blank for about a second rather than several.

## API layer

- One `$fetch.create()` instance (`$api`) in a Nuxt plugin — Nuxt's own client, not Axios; rationale in [`.claude/doc/axios-retirement.md`](../../doc/axios-retirement.md). `baseURL: '/api'` (relative on the server too), an `onRequest` hook attaches the auth-cookie token, and `onResponseError`/`onRequestError` hooks always **throw** a typed `ApiError`. Never toast in the transport. A failed mutation is toasted once, at the cache level, by `plugins/vue-query.ts` via `useNotify()` (opt out with `meta: { silent: true }` where a form shows the failure itself). A failed query is not: its surface renders the inline error state, and a toast beside it would say the same thing twice. The one query failure that toasts is a table's failed page change or re-sort, which `DataTable` reverts and reports itself (`/product-spec` → `spec.md` §5.4).
- All response shapes are typed in `types/api.ts`. Components never touch `$api` directly — only query composables do.
- Mock backend lives in `server/api/` (Nitro routes) returning realistic multi-market data with 100–250ms artificial latency, so loading skeletons are actually visible. Keep mock data generators in `server/utils/mock/`. The mock endpoints ARE the API contract — when the real backend arrives, only `baseURL` changes.

## i18n (en + zh-TW)

- `@nuxtjs/i18n` with lazy-loaded JSON per locale; default locale `en`, no prefix strategy decided in nuxt.config — don't change it casually, it affects every route.
- Key naming: `module.page.element` — e.g. `dashboard.kpi.revenue`, `team.members.inviteButton`. Shared strings go under `common.*`.
- **Zero hardcoded user-facing strings in templates or scripts.** Every new string is added to BOTH `en.json` and `zh-TW.json` in the same commit — a missing zh-TW key is a bug, not a TODO.
- Numbers, currency, and dates go through `Intl`-based formatters in `composables/useFormat.ts` (currency varies by market: USD/JPY/TWD/EUR; JPY and TWD render with no decimals — see `ZERO_DECIMAL_CURRENCIES`, which is display precision only and deliberately differs from storage).
- **Two kinds of time are never formatted in the viewer's zone.** A daily bucket is pinned to UTC. A customer's journey event is formatted in the `timeZone` it carries, with the zone named once above the timeline. Neither reads the browser's zone, so the server render matches the client's. The one surface that does is the Dashboard greeting and date, which render on the client only (§5 of the same doc). The rules are in `/product-spec` → `timezone-utc-buckets-for-mvp.md`; it has not yet settled which zone other exact times use.
- **AI text arrives in the interface language.** Every request for it sends the locale, and every query key for it includes the locale, so a language switch refetches it. A chat answer keeps the language it was asked in. The wire details are in `mock-api-contract` → *AI text and locale*.
- Layout must tolerate CJK: avoid fixed widths on text containers; test toggling to zh-TW when touching any layout.

## Roles & permissions (Admin / Analyst / Viewer)

- The permission map is ONE file: `app/constants/permissions.ts` — a map of ability strings (`'export:csv'`, `'team:manage'`, `'settings:billing'`) to allowed roles. Never scatter role checks like `role === 'admin'` through components.
- UI checks: `const { can } = useCan()` → `v-if="can('export:csv')"`. Viewer sees disabled controls with an explanatory tooltip only where the design specifies; otherwise hide.
- Route-level checks: `definePageMeta({ ability: 'team:manage' })` + the auth middleware redirects unauthorized roles. An Admin-only tab is its own child route with its own `ability` (`/settings/billing`), so *Hidden* hides its route as well as its tab.
- Client-side checks are UX, not security — note this in comments; the real backend must re-enforce.

## Charts (Apache ECharts)

Migrated from Chart.js — rationale and PR sequence in
[`.claude/doc/echarts-migration.md`](../../doc/echarts-migration.md).

- All charts go through wrapper components in `components/charts/` (e.g. `TrendLineChart.vue`, `Sparkline.vue`). Pages never import ECharts directly — everything renders through `BaseChart.vue`.
- Register chart types/components once in `app/utils/echarts.ts`, a side-effect module `BaseChart.vue` imports — not per component, and not a Nuxt plugin. Because it's an import rather than an app-wide plugin, ECharts only ships in the chunks of routes that actually render a chart. Each new chart type extends this one `use()` call and the `ChartOption` union beside it, never a second registration site.
- **Chart colors are hex in TypeScript, not CSS custom properties — and this is deliberate.** `MARKET_COLOR` in `app/constants/markets.ts` and `CHART_CHROME` in `app/composables/useChartTheme.ts` hold light/dark hex pairs. zrender's color parser only understands hex/`rgb()`/`hsl()`/the CSS named-color table — no `oklch()`, no `var()` resolution — so it cannot consume what Nuxt UI's `--ui-*` tokens resolve to. This is independent of which ECharts renderer is registered (Canvas or SVG): every chart uses at least one zrender-internal color computation (hover shading, `areaStyle` gradients) that needs a literal string either way. **Do not "unify" these values back into `--ui-*`.** They are the one sanctioned exception to the no-raw-hex rule; keep them visually coordinated with the `app.config.ts` palette by hand.
- Each market has ONE fixed color used everywhere it appears (charts, tags, legends), keyed by market in `MARKET_COLOR`. A market's color must never depend on how many series a chart happens to render — which is also why **ECharts' built-in `theme.color` array is not used**: it cycles by series index, so the same market changes color between charts. Always resolve explicitly via `colorForMarket()`.
- `useChartTheme()` derives everything from `isDark` as a `computed`. It must stay free of `getComputedStyle` and DOM reads so charts paint correctly during SSR and on first frame.
- Every chart has an accessible fallback: a hidden `<figcaption>` summarizing the data (see `BaseChart.vue`), and where the design calls for it, a toggleable data table.
- No component-test stub needed for `VChart` (rendered as `Echarts` — vue-echarts' component name, not the local import): `SVGRenderer` never calls `canvas.getContext('2d')`, so it doesn't hit `happy-dom`'s `null` return the way `CanvasRenderer` did. If a future chart type forces `CanvasRenderer` back on, re-add the stub — see PR 3 in `echarts-migration.md` for why it mattered then.

## Table conventions

- Tables go through `app/components/common/DataTable.vue`, a thin `UTable` wrapper bound to the `ApiListResponse<T>` / `ListQuery` contract in `types/api.ts`. Pages do not use `UTable` directly.
- `UTable` is built on TanStack Table (`useVueTable`), so going server-side means `:pagination-options="{ manualPagination: true, rowCount }"` **and** `:sorting-options="{ manualSorting: true }"` — they are two separate option bags, and missing either lets the table quietly re-sort or re-slice the one page it holds. Use this for any list that can grow; client-side mode is fine for small fixed sets.
- Standard features on analytics tables: sortable columns, column filters, global search, CSV export, an empty state via the `#empty` slot, and `column-pinning` for the sticky first columns on narrow viewports (pinning needs explicit column `size` values).
- **Sorting delegates to the server on the raw numeric field** — never coerce formatted currency strings client-side. Monetary columns sort on the **presentation-currency** amount, and the column states which currency it sorted on. How money cells render and sort is one decision, recorded once in **`/product-spec` → `currency-model.md`** (§3–4); read it before building any table with a money column. **Not yet implemented** — `CustomerList.vue` renders LTV in the functional currency only and sorts on that amount; tracked in issue #41.
- Export actions are permission-gated (`can('export:csv')`). Where the treatment is *disabled + tooltip* rather than hidden, the control is `aria-disabled`, never `disabled`, and is the tooltip's own trigger, not wrapped: a `disabled` button leaves the tab order and fires no events, and a wrapper never sees the button's focus. The tooltip doesn't open on touch, so activating the control explains the denial too (a toast).

## Comments

This codebase leans on comments to carry design intent, which only works while they stay true. Hold them to the same bar as the code.

- **Why, not what.** If a comment restates the line below it, delete it. `// Round-robin the markets so every one of the four is populated at any pool size` earns its place; `// build the customer` does not.
- **No history.** Never describe how the code used to behave, which bug prompted the change, or what was tried and rejected. That is what the commit message and the PR are for — a reader debugging under pressure needs the current contract, not a changelog. Rejected *designs* with lasting consequences go in [`.claude/doc/`](../../doc/README.md), never inline.
- **State the constraint, not the incident.** *"Offsets run backwards from `today`: a last-active stamp can only be in the past"* survives a rewrite of the arithmetic below it. *"The old version stamped a clock time and overshot"* is stale the moment anyone reads it.
- **Scannable.** One or two lines above the code they guard. A block running past ~5 lines is usually a design record filed in the wrong place.
- **Comment the surprising line, not the file.** A note at the point of the constraint beats a preamble the reader has to hold in their head.

A comment that would go stale if the code below changed shape is already a liability: tie it to the invariant, or drop it.

## Accessibility & quality floor

- Icon-only buttons always have `aria-label` (localized).
- Keyboard: visible focus states, Escape closes Drawer/Modal, focus returns to trigger.
- Respect `prefers-reduced-motion`. ECharts has no global animation default (unlike Chart.js), so `BaseChart.vue` forces `animation: false` into every chart's option itself when the OS asks for reduced motion. Nuxt UI components degrade themselves (shimmer → static muted text, indeterminate progress → pulse), so **never add a blanket `* { animation: none !important }`** — it overrides those graceful fallbacks with a worse one.
- WCAG AA contrast in both themes is the target, and for the MVP, look takes priority where the two conflict. The known exceptions are deliberate: the solid primary fill (white on `primary-600`, 3.65:1), warning badge text (`warning-600`, 2.74:1) and Nuxt UI's notification chip (white on `error-500`). Tokens alone don't guarantee AA: it holds because of the `--ink-*` text shades and the text-token rules under *Nuxt UI + Tailwind + design tokens*. A hardcoded color bypasses both, which is another reason the color rule is absolute. Check any new text color against the surface it actually sits on, in both themes.

## Testing & delivery

- How to test, the Vitest/`@nuxt/test-utils`/Playwright setup, and the GitHub Actions CI gate live in the `testing-and-ci` skill. One thing to note here: `package.json` declares `"type": "module"`, so configs are plain `.ts`/`.js` (`vitest.config.ts`, `playwright.config.ts`, `eslint.config.js`, `commitlint.config.js`); don't rename them to `.mts`/`.mjs`.
- Branching, commit conventions, Husky/commitlint hooks, the PR flow, and the Definition of Done live in the `dod-and-git-workflow` skill. Deploys are owned by **Vercel** (preview per PR, production on merge to `main`) — never scripted in CI.

## When unsure

- Styling a Nuxt UI component → the `ui` prop first, `app.config.ts` slot overrides second, `:deep()` last.
- Hydration mismatch → usually theme or locale read from the wrong place; both must come from cookies/SSR-safe sources.
- New dependency → check whether Nuxt UI or an existing lib already covers it before adding. Nuxt UI includes what used to be Pro, so reach for it before building a dashboard shell, chat surface, stepper, timeline or pricing table by hand.
- A color, radius or shadow you can't find a token for → it is almost certainly in Tailwind's theme. Adding a new custom property is a last resort, and chart hex is the only standing exception.
- Why something is the way it is → [`.claude/doc/`](../../doc/README.md).
