import { MARKETS } from '~/constants/markets'
import { CUSTOMER_SEGMENTS, CUSTOMER_SORT_FIELDS } from '~/constants/customers'
import { oneOfParam, pageParam, textParam, type FilterRegistry } from '~/utils/filterRegistry'

/**
 * The route→filters registry: the params each route accepts. A param is declared on the route
 * whose control sets it, and child routes inherit their parent's. Only routes whose pages exist
 * are listed, so nothing built from it can point at a 404. A route not listed accepts no params:
 * `/` reads the session default market directly (spec §4.2).
 */
export const ROUTE_FILTERS = {
  // Its tabs declare their own params, so the profile inherits none of the list's (spec §4.5).
  '/customers': {},
  '/customers/list': {
    q: textParam(),
    segment: oneOfParam(['all', ...CUSTOMER_SEGMENTS], { fixed: 'all' }),
    market: oneOfParam(['All', ...MARKETS], { session: 'defaultMarket' }),
    // No sort is the endpoint's own order, which the table's sort cycle returns to.
    sort: oneOfParam(['', ...CUSTOMER_SORT_FIELDS], { fixed: '' }),
    order: oneOfParam(['', 'asc', 'desc'], { fixed: '' }),
    page: pageParam(),
  },
} satisfies FilterRegistry

export type FilteredRoute = keyof typeof ROUTE_FILTERS
