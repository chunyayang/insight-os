import { sameFilterQuery, type FilterQuery } from '~/utils/filterRegistry'

/**
 * Page memory (spec §2): what each route last showed this session, keyed by route pattern.
 * Only the registry (`composables/useRouteFilters.ts`) touches it, and reads it only while the
 * URL is bare: the URL is the only live value. Rationale: `.claude/doc/filter-memory-in-pinia.md`.
 */
export const useFilterMemoryStore = defineStore('filterMemory', () => {
  const byRoute = ref<Record<string, FilterQuery>>({})

  function recall(pattern: string): FilterQuery | undefined {
    return byRoute.value[pattern]
  }

  // Unchanged memory is left alone: the registry re-resolves whenever memory changes.
  function remember(pattern: string, query: FilterQuery) {
    if (!sameFilterQuery(byRoute.value[pattern], query)) byRoute.value[pattern] = query
  }

  /** A setup store has no built-in `$reset`. */
  function reset() {
    byRoute.value = {}
  }

  return { byRoute, recall, remember, reset }
})
