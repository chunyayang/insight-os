import type { CustomerSegment } from '~/types/api'

export const CUSTOMER_SEGMENTS: readonly CustomerSegment[] = ['vip', 'loyal', 'new', 'at-risk']

/** The Customer List's sortable columns, each a field `/api/customers` sorts by. */
export const CUSTOMER_SORT_FIELDS = [
  'name',
  'lifetimeValue',
  'totalOrders',
  'lastActiveAt',
] as const
export type CustomerSortField = (typeof CUSTOMER_SORT_FIELDS)[number]
