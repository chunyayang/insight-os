import { describe, expect, it } from 'vitest'
import {
  filtersToQuery,
  oneOfParam,
  pageParam,
  rememberedFilters,
  resolveRouteFilters,
  routeFilterParams,
  statesFilters,
  textParam,
  withFilterQuery,
  type FilterQuery,
  type FilterRegistry,
  type SessionDefaults,
} from '../../app/utils/filterRegistry'

/**
 * Test-only: a parent whose controls bar every tab inherits, one tab with its own table
 * params, and a currency param defaulting to a setting, like Analytics' `?currency=`.
 */
const REGISTRY = {
  '/reports': {
    market: oneOfParam(['All', 'US', 'JP'], { session: 'defaultMarket' }),
    currency: oneOfParam(['USD', 'JPY'], { session: 'presentationCurrency' }),
  },
  '/reports/table': {
    q: textParam(),
    status: oneOfParam(['all', 'open', 'closed'], { fixed: 'all' }),
    page: pageParam(),
  },
  '/reports/table/detail': {},
  '/': {},
} satisfies FilterRegistry

const SESSION: SessionDefaults = { defaultMarket: 'US', presentationCurrency: 'USD' }
const TABLE = routeFilterParams(REGISTRY, '/reports/table')

function resolve(query: Record<string, string | null | string[]>, memory?: FilterQuery) {
  return resolveRouteFilters(TABLE, query, () => memory, SESSION)
}

describe('routeFilterParams', () => {
  it("gives a child its parent's params and its own", () => {
    expect(Object.keys(TABLE)).toEqual(['market', 'currency', 'q', 'status', 'page'])
  })

  it("gives a parent none of its child's", () => {
    expect(Object.keys(routeFilterParams(REGISTRY, '/reports'))).toEqual(['market', 'currency'])
  })

  it('passes params down every level', () => {
    expect(Object.keys(routeFilterParams(REGISTRY, '/reports/table/detail'))).toEqual(
      Object.keys(TABLE),
    )
  })

  it('makes `/` no one’s parent', () => {
    const registry = { '/': { q: textParam() }, '/other': {} } satisfies FilterRegistry
    expect(routeFilterParams(registry, '/other')).toEqual({})
  })
})

describe('resolveRouteFilters', () => {
  const MEMORY = { market: 'JP', currency: 'JPY', q: 'tea', status: 'open' }

  it('restores memory for a bare URL', () => {
    expect(resolve({}, MEMORY).values).toEqual({ ...MEMORY, page: 1 })
  })

  it('takes defaults for a bare URL with nothing remembered', () => {
    expect(resolve({}).values).toEqual({
      market: 'US',
      currency: 'USD',
      q: '',
      status: 'all',
      page: 1,
    })
  })

  it('never fills a partial URL from memory: each missing param takes its default', () => {
    expect(resolve({ status: 'closed' }, MEMORY).values).toEqual({
      market: 'US',
      currency: 'USD',
      q: '',
      status: 'closed',
      page: 1,
    })
  })

  it('treats a URL carrying only an inherited param as partial, not bare', () => {
    expect(resolve({ market: 'JP' }, MEMORY).values).toMatchObject({ q: '', status: 'all' })
  })

  it('does not read memory at all for a partial URL', () => {
    let recalled = false
    resolveRouteFilters(TABLE, { q: 'x' }, () => ((recalled = true), MEMORY), SESSION)
    expect(recalled).toBe(false)
  })

  it('treats invalid values as absent', () => {
    expect(
      resolve({ market: 'FR', status: 'open', page: '0', currency: ['USD', 'JPY'] }).values,
    ).toEqual({ market: 'US', currency: 'USD', q: '', status: 'open', page: 1 })
  })

  it('treats a URL whose only params are invalid as bare', () => {
    expect(resolve({ market: 'FR', page: 'two' }, MEMORY).values).toMatchObject(MEMORY)
  })

  it('ignores params the route does not declare when deciding whether the URL is bare', () => {
    expect(resolve({ utm_source: 'mail' }, MEMORY).values).toMatchObject(MEMORY)
  })

  it('discards an invalid remembered value', () => {
    expect(resolve({}, { status: 'gone', q: 'tea' }).values).toMatchObject({
      status: 'all',
      q: 'tea',
    })
  })

  it('reads a page number only as a positive whole number', () => {
    for (const raw of ['0', '-1', '1.5', '01', '1e3', ' 2', 'abc']) {
      expect(resolve({ page: raw }).values.page).toBe(1)
    }
    expect(resolve({ page: '7' }).values.page).toBe(7)
  })
})

describe('what the URL states', () => {
  it('writes a session default even when it matches, and leaves fixed defaults out', () => {
    expect(resolve({}).query).toEqual({ market: 'US', currency: 'USD' })
  })

  it('writes what differs from a fixed default', () => {
    expect(resolve({ status: 'open', page: '3', q: ' tea ' }).query).toEqual({
      market: 'US',
      currency: 'USD',
      q: 'tea',
      status: 'open',
      page: '3',
    })
  })

  it('drops a written value the param would reject on read', () => {
    expect(filtersToQuery(TABLE, { market: 'FR', status: 'open', page: -2 })).toEqual({
      status: 'open',
    })
  })

  it('remembers everything but the page', () => {
    const { query } = resolve({ status: 'open', page: '3' })
    expect(rememberedFilters(TABLE, query)).toEqual({
      market: 'US',
      currency: 'USD',
      status: 'open',
    })
  })

  it("replaces the route's params and keeps the rest", () => {
    expect(
      withFilterQuery(TABLE, { status: 'open', page: '2', utm_source: 'mail' }, { q: 'tea' }),
    ).toEqual({ utm_source: 'mail', q: 'tea' })
  })

  it('says whether the URL already states the resolved values', () => {
    const { query } = resolve({})
    expect(statesFilters(TABLE, {}, query)).toBe(false)
    expect(statesFilters(TABLE, { ...query, utm_source: 'mail' }, query)).toBe(true)
    expect(statesFilters(TABLE, { ...query, page: '1' }, query)).toBe(false)
  })
})
