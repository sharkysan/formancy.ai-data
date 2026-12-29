import type { ListFilterTerm, ListSortTerm, ListView } from '@formancy/data-client'
import { conditionText } from '@formancy/data-client'

/*
 * A form's list views on the host page (0105), as data: which view a grid's
 * filter and sort are, and which one the grid opens on. A view is nothing
 * but a filter and a sort a list request carries, so the picker
 * (view-picker.tsx) holds no view of its own: what it shows is derived from
 * the section's filter and sort every time, and a condition the person
 * changes is said as their own at once.
 *
 * Which views a person is offered is the server's: `list.views`, only those
 * they could have built from what their list offers them.
 */

/** Two sorts are one when they order by the same fields in the same order, each the same way. */
export function sameSort(a: readonly ListSortTerm[], b: readonly ListSortTerm[]): boolean {
  return a.length === b.length && a.every((term, index) => term.field === b[index]?.field && term.direction === b[index]?.direction)
}

/** A filter's conditions in one spelling, whatever order they were applied in: each as the server tells two views apart by it (`conditionText`), sorted. */
const spelled = (filter: readonly ListFilterTerm[]): string[] => filter.map(conditionText).sort()

/**
 * Two filters are one when they hold the same conditions, whatever order
 * they were applied in: a filter names each field once (0104), so it is a
 * set by field, and a condition is its whole term -- another bound, another
 * operator or text as typed is another request, and several values in
 * another order are the same one (0206).
 */
function sameFilter(a: readonly ListFilterTerm[], b: readonly ListFilterTerm[]): boolean {
  if (a.length !== b.length) return false
  const theirs = spelled(b)
  return spelled(a).every((term, index) => term === theirs[index])
}

/** The first of `views` that is exactly `filter` and `sort`, or null: "All records" when both are empty, the person's own otherwise. */
export function viewMatching(views: readonly ListView[], filter: readonly ListFilterTerm[], sort: readonly ListSortTerm[]): ListView | null {
  return views.find((view) => sameSort(view.sort, sort) && sameFilter(view.filter, filter)) ?? null
}

/**
 * The first of `views` whose conditions are exactly `filter`, whatever its
 * sort, or null; null for no conditions, which are every view's that only
 * sorts. A view's conditions sorted another way are still the view's, not
 * the person's: their values are the administrator's (0106).
 */
export function viewFiltering(views: readonly ListView[], filter: readonly ListFilterTerm[]): ListView | null {
  return filter.length === 0 ? null : (views.find((view) => sameFilter(view.filter, filter)) ?? null)
}

/** The name a view is kept by (0151): the one it is published under, which is the same whichever language it is shown in (0242). */
export const keptName = (view: ListView): string => view.published ?? view.name

/** The view a grid opens on: the one the server offered as the default, or null for every record. */
export function openingView(views: readonly ListView[]): ListView | null {
  return views.find((view) => view.default === true) ?? null
}
