<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui'
import type { Customer, CustomerSegment, CustomerStatus, ListQuery } from '~/types/api'
import type { CsvExport } from '~/utils/csv'
import { MARKETS, type MarketFilter } from '~/constants/markets'
import { CUSTOMER_SEGMENTS, type CustomerSortField } from '~/constants/customers'

/**
 * There is deliberately NO currency selector on this page. Every LTV renders in its own
 * customer's market currency and is unaffected by the Analytics-scoped selector: a control
 * that isn't visible here must never silently change these numbers.
 */
const { t } = useI18n()
const fmt = useFormat()

const SEGMENT_KEY: Record<CustomerSegment, string> = {
  vip: 'vip',
  loyal: 'loyal',
  new: 'new',
  'at-risk': 'atRisk',
}

const STATUS_COLOR: Record<CustomerStatus, 'success' | 'warning' | 'neutral'> = {
  active: 'success',
  dormant: 'warning',
  churned: 'neutral',
}

const PAGE_SIZE = 20

/* ─────────────────────────── Query state ─────────────────────────── */

// Every filter, the page, and the sort live in the URL, declared on `/customers/list`.
const { values: filters, set: setFilters } = useRouteFilters('/customers/list')

type Filters = typeof filters.value

/** A filter change restarts at page 1: page 7 of a two-page result would render nothing. */
function applyFilters(patch: Partial<Filters>, options?: { replace?: boolean }) {
  setFilters({ ...patch, page: 1 }, options)
}

/** The `ListQuery` that goes on the wire, read off the URL. DataTable writes page and sort. */
const query = computed<ListQuery>({
  get: () => {
    const { q, segment, market, sort, order, page } = filters.value
    return {
      page,
      pageSize: PAGE_SIZE,
      market,
      q: q || undefined,
      segment: segment === 'all' ? undefined : segment,
      sort: sort || undefined,
      order: (sort && order) || undefined,
    }
  },
  // A page or sort change is a choice, so it pushes.
  set: (next) => setNavigation(next),
})

/**
 * DataTable writes only page and sort. It sorts only columns with `enableSorting`, all of them
 * sort fields, and the registry drops any other value.
 */
function setNavigation(next: ListQuery, options?: { replace?: boolean }) {
  setFilters(
    {
      page: next.page ?? 1,
      sort: (next.sort ?? '') as CustomerSortField | '',
      order: next.order ?? '',
    },
    options,
  )
}

const search = ref(filters.value.q)

// The URL can change under the box (back, a restore), so the box follows it, unless the two
// differ only by the whitespace being typed.
watch(
  () => filters.value.q,
  (q) => {
    if (search.value.trim() !== q) search.value = q
  },
)

// Debounced, and a refinement rather than a choice, so a search term costs one request and
// no history entries.
let searchTimer: ReturnType<typeof setTimeout> | undefined
watch(search, (text) => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    if (text.trim() !== filters.value.q) applyFilters({ q: text.trim() }, { replace: true })
  }, 300)
})
onBeforeUnmount(() => clearTimeout(searchTimer))

const { data, isFetching, isError, error, refetch } = useCustomersList(query)

const rows = computed(() => data.value?.data ?? [])

/* ─────────────────────────── Columns ─────────────────────────── */

/**
 * `enableSorting` is set only where /api/customers can actually sort. `size` records the width
 * each column is meant to hold — the table lays out content-sized until #50 lands.
 */
const columns = computed<TableColumn<Customer>[]>(() => [
  { accessorKey: 'name', header: t('customers.columns.name'), enableSorting: true, size: 240 },
  { accessorKey: 'market', header: t('customers.columns.market'), size: 130 },
  // LTV ranks on the raw functional amount, so a cross-market sort is currency-blind and a JPY
  // total always wins. The dual-currency cell and presentation-currency sort land in #41.
  {
    accessorKey: 'lifetimeValue',
    header: t('customers.columns.lifetimeValue'),
    enableSorting: true,
    size: 170,
  },
  {
    accessorKey: 'totalOrders',
    header: t('customers.columns.totalOrders'),
    enableSorting: true,
    size: 140,
  },
  {
    accessorKey: 'lastActiveAt',
    header: t('customers.columns.lastActive'),
    enableSorting: true,
    size: 170,
  },
  { accessorKey: 'status', header: t('customers.columns.status'), size: 130 },
])

const segmentItems = computed(() => [
  { label: t('customers.filters.allSegments'), value: 'all' },
  ...CUSTOMER_SEGMENTS.map((value) => ({
    label: t(`customers.segments.${SEGMENT_KEY[value]}`),
    value,
  })),
])

const marketItems = computed(() => [
  { label: t('common.markets.all'), value: 'All' },
  ...MARKETS.map((code) => ({ label: t(`common.markets.${code.toLowerCase()}`), value: code })),
])

/* ─────────────────────────── CSV ─────────────────────────── */

/**
 * Raw values, not rendered cells: the amount as a number with its currency in its own column,
 * the timestamp as ISO. A spreadsheet can sum the first and parse the second; it can do
 * neither with "¥1,234" or "5 days ago".
 */
const csv = computed<CsvExport<Customer>>(() => ({
  filename: 'customers',
  columns: [
    { key: 'name', label: t('customers.columns.name'), value: (row) => row.name },
    { key: 'email', label: t('customers.columns.email'), value: (row) => row.email },
    { key: 'market', label: t('customers.columns.market'), value: (row) => row.market },
    { key: 'segment', label: t('customers.columns.segment'), value: (row) => row.segment },
    {
      key: 'lifetimeValue',
      label: t('customers.columns.lifetimeValue'),
      value: (row) => row.lifetimeValue[row.functionalCurrency],
    },
    {
      key: 'currency',
      label: t('customers.columns.currency'),
      value: (row) => row.functionalCurrency,
    },
    {
      key: 'totalOrders',
      label: t('customers.columns.totalOrders'),
      value: (row) => row.totalOrders,
    },
    {
      key: 'lastActiveAt',
      label: t('customers.columns.lastActive'),
      value: (row) => row.lastActiveAt,
    },
    { key: 'status', label: t('customers.columns.status'), value: (row) => row.status },
  ],
}))
</script>

<template>
  <CommonDataTable
    v-model:query="query"
    :columns="columns"
    :rows="rows"
    :pagination="data?.pagination"
    :loading="isFetching"
    :error="isError ? error : undefined"
    :caption="t('customers.list.caption')"
    :pinned-columns="['name']"
    empty-icon="i-lucide-users"
    :empty-title="t('customers.list.emptyTitle')"
    :empty-description="t('customers.list.emptyDescription')"
    :csv="csv"
    @retry="refetch()"
    @revert="setNavigation($event, { replace: true })"
  >
    <template #toolbar>
      <UInput
        v-model="search"
        icon="i-lucide-search"
        size="sm"
        :placeholder="t('customers.filters.searchPlaceholder')"
        :aria-label="t('customers.filters.search')"
        class="customers__search"
      />
      <USelect
        :model-value="filters.segment"
        :items="segmentItems"
        size="sm"
        :aria-label="t('customers.filters.segment')"
        @update:model-value="applyFilters({ segment: $event as CustomerSegment | 'all' })"
      />
      <USelect
        :model-value="filters.market"
        :items="marketItems"
        size="sm"
        :aria-label="t('customers.filters.market')"
        @update:model-value="applyFilters({ market: $event as MarketFilter })"
      />
    </template>

    <template #name-cell="{ row }">
      <div class="customers__name">
        <span class="customers__name-primary">{{ row.original.name }}</span>
        <span class="customers__email">{{ row.original.email }}</span>
      </div>
    </template>

    <template #market-cell="{ row }">
      <UBadge color="neutral" variant="subtle" :label="row.original.market" />
    </template>

    <!-- Functional currency per record — the market column beside it says which one. -->
    <template #lifetimeValue-cell="{ row }">
      <span class="customers__money">
        {{
          fmt.currency(
            row.original.lifetimeValue[row.original.functionalCurrency],
            row.original.functionalCurrency,
          )
        }}
      </span>
    </template>

    <template #totalOrders-cell="{ row }">
      {{ fmt.number(row.original.totalOrders) }}
    </template>

    <template #lastActiveAt-cell="{ row }">
      <time :datetime="row.original.lastActiveAt" :title="fmt.dateTime(row.original.lastActiveAt)">
        {{ fmt.relativeTime(row.original.lastActiveAt) }}
      </time>
    </template>

    <template #status-cell="{ row }">
      <UBadge
        :color="STATUS_COLOR[row.original.status as CustomerStatus]"
        variant="subtle"
        :label="t(`customers.statuses.${row.original.status}`)"
      />
    </template>
  </CommonDataTable>
</template>

<style scoped>
.customers__search {
  min-width: 14rem;
}

.customers__name {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.customers__name-primary {
  color: var(--ui-text-highlighted);
  font-weight: 600;
}

.customers__email {
  color: var(--ui-text-muted);
  font-size: 0.8125rem;
}

.customers__money {
  color: var(--ui-text-highlighted);
  font-variant-numeric: tabular-nums;
}
</style>
