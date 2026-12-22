import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, type Component } from 'vue'
import { mockNuxtImport, mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { createError } from 'h3'
import { useQueryClient } from '@tanstack/vue-query'
import DataTable from '../../app/components/common/DataTable.vue'
import CustomerList from '../../app/components/customers/CustomerList.vue'
import { useAuth } from '../../app/composables/useAuth'
import { useRouteFilters } from '../../app/composables/useRouteFilters'
import { useAuthStore } from '../../app/stores/auth'
import type { ApiListResponse, Customer } from '../../app/types/api'
import { UApp } from '#components'
import { withNuxtContext } from './support/context'
import { seedOrgSettings, seedUserSettings } from './support/settings'

const { navigations } = vi.hoisted(() => ({
  navigations: [] as { query: unknown; replace: boolean }[],
}))
mockNuxtImport(navigateTo, (original) => (...args: Parameters<typeof original>) => {
  const [to, options] = args
  if (typeof to === 'object' && to && 'query' in to) {
    navigations.push({ query: to.query, replace: Boolean(options?.replace) })
  }
  return original(...args)
})

const requests: Record<string, string>[] = []
/** A page the endpoint answers with a server error. */
let failingPage: string | undefined
registerEndpoint('/api/customers', (event: { path: string }) => {
  const params = Object.fromEntries(new URL(event.path, 'http://x').searchParams)
  requests.push(params)
  if (params.page === failingPage) throw createError({ statusCode: 500 })
  return {
    data: [],
    pagination: { page: Number(params.page), pageSize: 20, total: 0, totalPages: 0 },
  } as unknown as ApiListResponse<Customer>
})

const USER_ID = 'u-1'

let filters: ReturnType<typeof useRouteFilters<'/customers/list'>>
let auth: ReturnType<typeof useAuth>
const Probe = defineComponent({
  setup() {
    filters = useRouteFilters('/customers/list')
    auth = useAuth()
    return () => h('div')
  },
})

const currentQuery = () => useRouter().currentRoute.value.query

describe('useRouteFilters', () => {
  let unmount = () => {}

  beforeEach(() => {
    withNuxtContext(() => useQueryClient().clear())
    useAuthStore().signIn({
      token: 'demo.admin',
      user: { id: USER_ID, name: 'Test User', email: 't@x.com', role: 'admin' },
    })
    seedUserSettings({ defaultMarket: 'TW' }, USER_ID)
    seedOrgSettings({ presentationCurrency: 'USD' })
    navigations.length = 0
    requests.length = 0
  })

  afterEach(async () => {
    unmount()
    unmount = () => {}
    // Memory lasts the session; a role switch is the one way in to empty it.
    await auth?.switchRole('analyst')
    useAuthStore().signOut()
  })

  async function visit(route: string, component = Probe) {
    unmount()
    const wrapper = await mountSuspended(component, { route })
    unmount = () => wrapper.unmount()
    return wrapper
  }

  it('writes a session default into a bare URL with replace, even though it matches', async () => {
    await visit('/customers/list')

    await vi.waitFor(() => expect(currentQuery()).toEqual({ market: 'TW' }))
    expect(navigations).toEqual([{ query: { market: 'TW' }, replace: true }])
  })

  it('removes fixed defaults and invalid values from the URL with replace', async () => {
    await visit('/customers/list?market=TW&segment=all&page=1&sort=email&utm_source=mail')

    await vi.waitFor(() => expect(currentQuery()).toEqual({ market: 'TW', utm_source: 'mail' }))
    expect(navigations.at(-1)?.replace).toBe(true)
  })

  it('leaves a URL that already states its values alone', async () => {
    await visit('/customers/list?market=JP&segment=vip')
    await new Promise((resolve) => setTimeout(resolve, 20))

    expect(navigations).toEqual([])
    expect(filters.values.value).toMatchObject({ market: 'JP', segment: 'vip', page: 1 })
  })

  it('pushes a choice and replaces a refinement', async () => {
    await visit('/customers/list?market=JP')

    await filters.set({ segment: 'vip' })
    await filters.set({ q: 'tea' }, { replace: true })

    expect(navigations).toEqual([
      { query: { market: 'JP', segment: 'vip' }, replace: false },
      { query: { market: 'JP', segment: 'vip', q: 'tea' }, replace: true },
    ])
    expect(currentQuery()).toEqual({ market: 'JP', segment: 'vip', q: 'tea' })
  })

  it('restores memory, without the page, into a bare URL', async () => {
    await visit('/customers/list?market=JP&segment=vip&page=3')
    await vi.waitFor(() => expect(currentQuery().page).toBe('3'))

    await visit('/customers/list')

    await vi.waitFor(() => expect(currentQuery()).toEqual({ market: 'JP', segment: 'vip' }))
    expect(navigations.at(-1)?.replace).toBe(true)
  })

  it('never fills a partial URL from memory', async () => {
    await visit('/customers/list?market=JP&segment=vip&q=tea')
    await new Promise((resolve) => setTimeout(resolve, 20))

    await visit('/customers/list?segment=loyal')

    await vi.waitFor(() => expect(currentQuery()).toEqual({ market: 'TW', segment: 'loyal' }))
  })

  it('forgets memory on a role switch', async () => {
    await visit('/customers/list?market=JP&segment=vip')
    await new Promise((resolve) => setTimeout(resolve, 20))

    await auth.switchRole('analyst')
    await visit('/customers/list')

    await vi.waitFor(() => expect(currentQuery()).toEqual({ market: 'TW' }))
  })
})

describe('the Customer List on the registry', () => {
  let unmount = () => {}

  beforeEach(() => {
    withNuxtContext(() => useQueryClient().clear())
    useAuthStore().signIn({
      token: 'demo.admin',
      user: { id: USER_ID, name: 'Test User', email: 't@x.com', role: 'admin' },
    })
    seedUserSettings({ defaultMarket: 'All' }, USER_ID)
    seedOrgSettings({ presentationCurrency: 'USD' })
    navigations.length = 0
    requests.length = 0
  })

  afterEach(async () => {
    failingPage = undefined
    unmount()
    await auth?.switchRole('analyst')
    useAuthStore().signOut()
  })

  async function open(route: string) {
    const wrapper = await mountSuspended(
      defineComponent({
        setup() {
          auth = useAuth()
          // UApp provides the TooltipProvider DataTable's export control needs.
          return () => h(UApp as Component, null, { default: () => h(CustomerList) })
        },
      }),
      { route },
    )
    unmount = () => wrapper.unmount()
    return wrapper
  }

  it('reproduces a shared URL', async () => {
    await open('/customers/list?market=JP&segment=vip&q=tea&sort=name&order=desc&page=2')

    await vi.waitFor(() =>
      expect(requests).toEqual([
        {
          page: '2',
          pageSize: '20',
          market: 'JP',
          q: 'tea',
          segment: 'vip',
          sort: 'name',
          order: 'desc',
        },
      ]),
    )
  })

  it('puts a changed filter in the URL and the query key, back on page 1', async () => {
    const wrapper = await open('/customers/list?market=All&page=4')
    await vi.waitFor(() => expect(requests.at(-1)).toMatchObject({ market: 'All', page: '4' }))

    const [segment, market] = wrapper.findAllComponents({ name: 'USelect' })
    market!.vm.$emit('update:modelValue', 'DE')
    await vi.waitFor(() => expect(currentQuery()).toEqual({ market: 'DE' }))
    segment!.vm.$emit('update:modelValue', 'at-risk')
    await vi.waitFor(() => expect(currentQuery()).toEqual({ market: 'DE', segment: 'at-risk' }))

    await vi.waitFor(() =>
      expect(requests.at(-1)).toEqual({
        page: '1',
        pageSize: '20',
        market: 'DE',
        segment: 'at-risk',
      }),
    )
  })

  it('writes the search term, debounced and trimmed', async () => {
    const wrapper = await open('/customers/list?market=All')

    await wrapper.find('input').setValue('  tea ')

    await vi.waitFor(() => expect(currentQuery()).toEqual({ market: 'All', q: 'tea' }))
    await vi.waitFor(() => expect(requests.at(-1)).toMatchObject({ q: 'tea' }))
  })

  it('goes back from a failed page change with replace, adding no history entry of its own', async () => {
    // Retries would only delay the failure this test is about.
    withNuxtContext(() => useQueryClient().setQueryDefaults(['customers'], { retry: false }))
    failingPage = '2'
    const wrapper = await open('/customers/list?market=All')
    await vi.waitFor(() => expect(requests).toHaveLength(1))

    // What the pager writes.
    const table = wrapper.findComponent(DataTable as Component)
    table.vm.$emit('update:query', { page: 2, pageSize: 20, market: 'All' })

    // The spy logs a navigation when it starts, so wait for the route to settle too.
    await vi.waitFor(() => {
      expect(navigations).toHaveLength(2)
      expect(currentQuery()).toEqual({ market: 'All' })
    })
    expect(navigations).toEqual([
      { query: { market: 'All', page: '2' }, replace: false },
      { query: { market: 'All' }, replace: true },
    ])
  })
})

describe('/customers', () => {
  afterEach(() => useAuthStore().signOut())

  it('opens the list, keeping the URL', async () => {
    useAuthStore().signIn({
      token: 'demo.admin',
      user: { id: USER_ID, name: 'Test User', email: 't@x.com', role: 'admin' },
    })
    await useRouter().push('/customers?market=JP')

    expect(useRouter().currentRoute.value.fullPath).toBe('/customers/list?market=JP')
  })
})
