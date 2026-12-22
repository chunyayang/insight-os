import { ROUTE_FILTERS, type FilteredRoute } from '~/constants/routeFilters'
import {
  filtersToQuery,
  rememberedFilters,
  resolveRouteFilters,
  routeFilterParams,
  statesFilters,
  withFilterQuery,
  type FilterQuery,
  type RouteFilterValues,
} from '~/utils/filterRegistry'

type Values<P extends FilteredRoute> = RouteFilterValues<typeof ROUTE_FILTERS, P>

/**
 * A route's filters, resolved through the registry. `values` is read from the URL, from page
 * memory when the URL is bare, or else from defaults, and whatever didn't come from the URL is
 * written into it with `replace`. `set` writes with `push` (a choice) unless told to `replace`
 * (a refinement, such as a debounced search).
 *
 * `pattern` types the values. Resolution runs for the route on screen, so a parent's controls
 * and its tab's table agree on whether the URL is bare.
 */
export function useRouteFilters<P extends FilteredRoute>(pattern: P) {
  const route = useRoute()
  const memory = useFilterMemoryStore()
  const { defaultMarket } = useUserSettingsQuery()
  const { presentationCurrency } = useOrgSettingsQuery()

  // The route on screen, when it is `pattern` or one of its children.
  const routePattern = computed(() => {
    const leaf = route.matched.at(-1)?.path ?? pattern
    return leaf === pattern || leaf.startsWith(`${pattern}/`) ? leaf : pattern
  })
  const params = computed(() => routeFilterParams(ROUTE_FILTERS, routePattern.value))

  const resolved = computed(() =>
    resolveRouteFilters(params.value, route.query, () => memory.recall(routePattern.value), {
      defaultMarket: defaultMarket.value,
      presentationCurrency: presentationCurrency.value,
    }),
  )

  const values = computed(() => resolved.value.values as Values<P>)

  function write(filters: FilterQuery, replace: boolean) {
    return navigateTo(
      {
        path: route.path,
        query: withFilterQuery(params.value, route.query, filters),
        hash: route.hash,
      },
      { replace },
    )
  }

  function set(patch: Partial<Values<P>>, { replace = false } = {}) {
    return write(filtersToQuery(params.value, { ...resolved.value.values, ...patch }), replace)
  }

  // Client only: the server's memory is always empty, and its render already shows the
  // resolved values, so writing them into the address bar can wait for the browser.
  onMounted(() => {
    watch(
      // One string, compared by content: a getter returning a fresh object or array would fire
      // on every recompute, and re-record memory the moment a role switch empties it.
      () => `${routePattern.value} ${route.fullPath} ${JSON.stringify(resolved.value.query)}`,
      () => {
        const { query } = resolved.value
        // Records a view opened from a link too: memory is what the page last showed.
        memory.remember(routePattern.value, rememberedFilters(params.value, query))
        if (!statesFilters(params.value, route.query, query)) write(query, true)
      },
      { immediate: true },
    )
  })

  return { values, set }
}

/** Empties page memory, for `useAuth().switchRole`. Sign-out loads a new page, which empties it. */
export function useFilterMemoryReset() {
  const memory = useFilterMemoryStore()
  return () => memory.reset()
}
