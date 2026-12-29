/*
 * The workspace's address (0047): which form is open, in which layout and
 * which view, as a fragment -- `#form=<id>&layout=<layout>&view=<view>` --
 * and never which record. A record token spells its key (0023), and a URL,
 * fragment included, goes into the browser's history, which a browser may
 * sync; so the open record lives in memory only, and a reload or a shared
 * link opens the form and its layout, never a record. The host token is in
 * no URL either (0029).
 *
 * Drill down (0090) adds `&level=<n>` to its record view: how deep the level
 * shown is, a number, never which records the levels hold. The levels are
 * in memory, so an address with a level arrives on the records too.
 *
 * A fragment rather than a query string: a fragment never leaves the
 * browser, and a query string is part of a request line a proxy may log.
 */

import type { Page } from './page.js'
import type { Text } from './say.js'

export const LAYOUTS = ['side-by-side', 'stacked', 'separate', 'drill'] as const
export type Layout = (typeof LAYOUTS)[number]

export const LAYOUT_LABELS = {
  'side-by-side': 'Side by side',
  stacked: 'Stacked',
  separate: 'Separate views',
  drill: 'Drill down',
} as const satisfies Readonly<Record<Layout, Text>>

export const VIEWS = ['records', 'record'] as const
export type View = (typeof VIEWS)[number]

/** What the page writes into the address. */
export interface Place {
  form: string | null
  layout: Layout
  view: View
  /** In Drill down's record view, the level shown: 1 for the record, 2 for a child row of it, and so on. */
  level?: number | undefined
}

/**
 * What an address asked for. A key the page does not know, a value it does
 * not read, or a key's second spelling is left out: nothing acts on it, and
 * the page writes its own state over the address.
 */
export interface Asked {
  form: string | null
  layout: Layout | null
  view: View | null
  level: number | null
}

const KEYS = new Set(['form', 'layout', 'view', 'level'])

const isLayout = (value: string): value is Layout => (LAYOUTS as readonly string[]).includes(value)
const isView = (value: string): value is View => (VIEWS as readonly string[]).includes(value)
/** A whole number from one, as the page writes it: no sign, no leading zero, nothing after. */
const levelOf = (value: string): number | null => (/^[1-9]\d*$/.test(value) ? Number(value) : null)

/** The fragment for `place`: the form when one is open, then the layout and the view, and in Drill down's record view the level. */
export function fragmentOf(place: Place): string {
  const params = new URLSearchParams()
  if (place.form !== null) params.set('form', place.form)
  params.set('layout', place.layout)
  params.set('view', place.view)
  if (place.layout === 'drill' && place.view === 'record') params.set('level', String(place.level ?? 1))
  return `#${params.toString()}`
}

/** What `hash` -- `location.hash`, with or without its `#` -- asks for. */
export function readFragment(hash: string): Asked {
  const params = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash)
  const asked: Asked = { form: null, layout: null, view: null, level: null }
  const seen = new Set<string>()
  for (const [key, value] of params) {
    if (!KEYS.has(key) || seen.has(key)) continue
    seen.add(key)
    if (key === 'form') asked.form = value
    else if (key === 'layout') asked.layout = isLayout(value) ? value : null
    else if (key === 'view') asked.view = isView(value) ? value : null
    else asked.level = levelOf(value)
  }
  return asked
}

/** The level a place shows in Drill down: 0 for the records, the record view's level otherwise, 1 when it names none. */
export function levelShown(place: { view: View | null; level?: number | null | undefined }): number {
  return place.view === 'record' ? (place.level ?? 1) : 0
}

/** The layout nobody chose: Separate views on a phone (UX-SPEC D14); elsewhere Side by side on the everyday page (0210), and Stacked, the records above the record, on the classic one. */
export function usualLayout(page: Page, phone: boolean): Layout {
  return phone ? 'separate' : page === 'everyday' ? 'side-by-side' : 'stacked'
}

/**
 * Where a person arrives after signing in: the fragment's form when the menu
 * names it, and never otherwise -- a form outside the menu is not asked for,
 * and no other opens in its place. Where the fragment names none (0234): the
 * only form of a menu of one, the form opened last in this browser, or the
 * first of the deployment's `start` the menu names; none of these, no form;
 * the fragment's layout, else the one the viewer chose last in this browser
 * (0145), else the page's and the window's (`usualLayout`); and the records view,
 * since no record is open yet. The workspace writes this place over the
 * address it arrived on, so whatever else the address said -- a key it does
 * not read, a record token pasted in -- does not stay in the history.
 */
export function arrival({
  hash,
  menu,
  phone,
  kept,
  last = null,
  start = [],
  page = 'classic',
}: {
  hash: string
  menu: readonly string[]
  phone: boolean
  kept: Layout | null
  /** The form opened last in this browser. */
  last?: string | null
  /** The forms this deployment opens on, the first a person may read. */
  start?: readonly string[]
  page?: Page
}): Place {
  const asked = readFragment(hash)
  const usual = asked.form !== null ? [asked.form] : menu.length === 1 ? menu : [...(last === null ? [] : [last]), ...start]
  const form = usual.find((id) => menu.includes(id)) ?? null
  const layout = asked.layout ?? kept ?? usualLayout(page, phone)
  return { form, layout, view: 'records' }
}
