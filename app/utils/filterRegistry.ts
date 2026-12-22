import type { LocationQuery, LocationQueryRaw } from 'vue-router'

/**
 * The route→filters registry's logic, pure so it can be tested against a registry of its own.
 * The app's registry is `constants/routeFilters.ts`; `composables/useRouteFilters.ts` connects
 * it to the router and to page memory. Rules: `stack-conventions` → State management.
 */

/** Settings a param can take its default from (spec §4.10). */
export type SessionDefault = 'defaultMarket' | 'presentationCurrency'
export type SessionDefaults = Record<SessionDefault, string>

export type FilterValue = string | number

export interface FilterParam<T extends FilterValue = FilterValue> {
  /** Validates a raw query value. `undefined` rejects it, and the param counts as absent. */
  parse: (raw: string) => T | undefined
  /** A fixed default is left out of the URL; a session default is always written. */
  default: { fixed: T } | { session: SessionDefault }
  /** False for a param that restarts on every visit, like `page`. */
  remember: boolean
}

export type RouteFilterParams = Record<string, FilterParam>

/** Route pattern → the params that route declares itself. A child route inherits its parent's. */
export type FilterRegistry = Record<string, RouteFilterParams>

/** A route's params as the URL writes them: one string each. */
export type FilterQuery = Record<string, string>

export interface ResolvedFilters {
  values: Record<string, FilterValue>
  /** `values` as the URL should state them. */
  query: FilterQuery
}

/* ─────────────────────────── Params ─────────────────────────── */

export function oneOfParam<const T extends string>(
  values: readonly T[],
  fallback: FilterParam<T>['default'],
  { remember = true } = {},
): FilterParam<T> {
  const allowed: readonly string[] = values
  return {
    parse: (raw) => (allowed.includes(raw) ? (raw as T) : undefined),
    default: fallback,
    remember,
  }
}

export function textParam(): FilterParam<string> {
  return { parse: (raw) => raw.trim(), default: { fixed: '' }, remember: true }
}

/** A 1-based page number. Never remembered: a page reached again starts at the first page. */
export function pageParam(): FilterParam<number> {
  return {
    parse: (raw) => (/^[1-9]\d{0,8}$/.test(raw) ? Number(raw) : undefined),
    default: { fixed: 1 },
    remember: false,
  }
}

/* ─────────────────────────── Routes ─────────────────────────── */

/**
 * `/a/b` → `['/a', '/a/b']`. Ancestry is read off the path because Nuxt nests `x/y.vue` inside
 * `x.vue` whenever both exist. `/` is no one's parent: `index.vue` nests nothing.
 */
function lineage(pattern: string): string[] {
  const segments = pattern.split('/').filter(Boolean)
  if (segments.length === 0) return [pattern]
  return segments.map((_, i) => `/${segments.slice(0, i + 1).join('/')}`)
}

/** The params a route accepts: its ancestors' and its own. */
export function routeFilterParams(registry: FilterRegistry, pattern: string): RouteFilterParams {
  return Object.assign({}, ...lineage(pattern).map((p) => registry[p] ?? {}))
}

/* ─────────────────────────── Resolution ─────────────────────────── */

function read(params: RouteFilterParams, query: LocationQuery): Record<string, FilterValue> {
  const values: Record<string, FilterValue> = {}
  for (const [key, param] of Object.entries(params)) {
    const raw = query[key]
    // `?key` with no value reads as null, and a repeated key as an array: neither is a value.
    if (typeof raw !== 'string') continue
    const value = param.parse(raw)
    if (value !== undefined) values[key] = value
  }
  return values
}

/**
 * Resolves the whole URL at once (spec §2). A URL carrying none of the route's params restores
 * memory; a URL carrying any is the whole scope, and each param it leaves out takes its default,
 * never memory, or a shared link would open on the recipient's memory. An invalid value counts
 * as absent, so a URL whose only params are invalid is bare. `recall` runs only for a bare URL.
 */
export function resolveRouteFilters(
  params: RouteFilterParams,
  query: LocationQuery,
  recall: () => FilterQuery | undefined,
  session: SessionDefaults,
): ResolvedFilters {
  let found = read(params, query)
  if (Object.keys(found).length === 0) found = read(params, recall() ?? {})

  const values: Record<string, FilterValue> = {}
  for (const [key, param] of Object.entries(params)) {
    values[key] =
      found[key] ??
      ('fixed' in param.default ? param.default.fixed : session[param.default.session])
  }
  return { values, query: filtersToQuery(params, values) }
}

/**
 * Omits only fixed defaults. A session default is written even when it matches, so a shared
 * link opens on the sender's value rather than being filled in by the recipient's settings.
 * Values are validated here too, so a write can't put into the URL what a read would discard.
 */
export function filtersToQuery(
  params: RouteFilterParams,
  values: Partial<Record<string, FilterValue>>,
): FilterQuery {
  const query: FilterQuery = {}
  for (const [key, param] of Object.entries(params)) {
    const raw = values[key]
    if (raw === undefined) continue
    const value = param.parse(String(raw))
    if (value === undefined) continue
    if ('fixed' in param.default && value === param.default.fixed) continue
    query[key] = String(value)
  }
  return query
}

/** What page memory keeps of a resolved URL: everything but the params that restart each visit. */
export function rememberedFilters(params: RouteFilterParams, query: FilterQuery): FilterQuery {
  return Object.fromEntries(Object.entries(query).filter(([key]) => params[key]?.remember))
}

/** `current` with the route's params replaced by `filters`. Params the route doesn't declare stay. */
export function withFilterQuery(
  params: RouteFilterParams,
  current: LocationQuery,
  filters: FilterQuery,
): LocationQueryRaw {
  const kept = Object.entries(current).filter(([key]) => !(key in params))
  return { ...Object.fromEntries(kept), ...filters }
}

/** Whether `current` already states `filters` exactly, for the route's params. */
export function statesFilters(
  params: RouteFilterParams,
  current: LocationQuery,
  filters: FilterQuery,
): boolean {
  return Object.keys(params).every((key) => current[key] === filters[key])
}

export function sameFilterQuery(a: FilterQuery | undefined, b: FilterQuery | undefined): boolean {
  if (!a || !b) return a === b
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length && keys.every((key) => a[key] === b[key])
}

/* ─────────────────────────── Types ─────────────────────────── */

export type FilterValues<P extends RouteFilterParams> = {
  [K in keyof P]: P[K] extends FilterParam<infer T> ? T : never
}

/** `/a/b/c` → `/a/b`; a top-level pattern → `''`. */
type ParentPattern<
  P extends string,
  Acc extends string = '',
> = P extends `/${infer Head}/${infer Rest}` ? ParentPattern<`/${Rest}`, `${Acc}/${Head}`> : Acc
type Lineage<P extends string> =
  P | (ParentPattern<P> extends '' ? never : Lineage<ParentPattern<P>>)
type UnionToIntersection<U> = (U extends unknown ? (u: U) => void : never) extends (
  i: infer I,
) => void
  ? I
  : never

/** What a route resolves to, its ancestors' params included: the type `routeFilterParams` reads. */
export type RouteFilterValues<
  R extends FilterRegistry,
  P extends keyof R & string,
> = UnionToIntersection<{ [Q in Lineage<P> & keyof R]: FilterValues<R[Q]> }[Lineage<P> & keyof R]>
