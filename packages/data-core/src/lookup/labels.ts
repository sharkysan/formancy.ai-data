import { couldBeLabel, NOTHING } from './label.js'
import { labelOf, tokenFor } from './rows.js'
import type { FoundRow } from './rows.js'
import type { LabelMatch, LookupConfig } from './types.js'
import { isLookupKeyType } from './values.js'

/*
 * A lookup's options found by their labels (0184): a file's column of
 * labels fills its lookup where exactly one option bears the cell's text
 * as its label, exactly -- code point for code point, as `formatLabel`
 * makes it.
 *
 * A label is not a column. It is made from the display values -- each
 * cleaned, NULL and blank ones skipped, joined by LABEL_SEPARATOR -- or
 * from the key where nothing is shown, and neither engine cleans text as
 * JavaScript's `\s` and `\p{Cc}` do. So the database only narrows: one
 * statement reads the rows, under the person's filters, whose skeleton --
 * their display values, or their key, run together with every character
 * in LABEL_IGNORED taken out -- is the skeleton of a label asked. Cleaning
 * changes, adds and removes no character outside LABEL_IGNORED, so a row
 * bearing a label has its skeleton, and the statement misses none; and
 * `labelMatches` decides with the label a page of options shows
 * (`labelOf`), so what a person was offered and what their label names
 * cannot disagree. Each adapter builds that statement from `labelQuery`
 * and answers with `labelMatches`, and decides nothing of its own.
 */

/** Code points from `first` to `last`, both included, as text. */
const span = (first: number, last: number): string => String.fromCodePoint(...Array.from({ length: last - first + 1 }, (_, index) => first + index))

/**
 * Every character a label's skeleton leaves out: each `formatLabel`
 * replaces, collapses or trims -- the controls, C0, DEL and C1, which are
 * `\p{Cc}`, and every character JavaScript's `\s` matches -- and the
 * separator's middle `·`, which joins values. Leaving the separator out
 * makes a row's skeleton its display values run together, blank ones and
 * all, so no engine needs to know which value is blank. More than these
 * would only read more rows; fewer would miss rows, which `labels.test.ts`
 * holds against this runtime's Unicode. U+0000 among them: SQL Server text
 * may hold it, and PostgreSQL's never does, so its adapter binds the rest.
 */
export const LABEL_IGNORED: string = [
  span(0x00, 0x20),
  span(0x7f, 0xa0),
  // The separator's middle dot, then the spaces and line ends past Latin-1.
  ...[0xb7, 0x1680, 0x2028, 0x2029, 0x202f, 0x205f, 0x3000, 0xfeff].map((point) => String.fromCodePoint(point)),
  span(0x2000, 0x200a),
].join('')

const IGNORED = new Set(LABEL_IGNORED)

/** A text with every character of LABEL_IGNORED taken out: what a row's skeleton is compared with. */
export function labelSkeleton(text: string): string {
  let kept = ''
  for (const character of text) if (!IGNORED.has(character)) kept += character
  return kept
}

/** What one statement asks for a page's labels, made by `labelQuery`. */
export interface LabelQuery {
  /** The labels asked about, each once, in the order given. Empty: ask the database nothing. */
  readonly labels: readonly string[]
  /**
   * The skeletons a row is read for, each once: a row whose display values
   * run together, or whose key's values do, each as its canonical text and
   * with LABEL_IGNORED taken out, are one of these. Null where nothing
   * narrows: the statement reads the rows under the filters, up to `limit`.
   */
  readonly skeletons: readonly string[] | null
  /** The most rows the statement reads, a page of options for each label: one more, and no label it asked can be told (`too-many`). */
  readonly limit: number
}

/**
 * The statement to ask for `labels`: each label a cell could be, once, in
 * the order given, with the skeletons a row bearing one has -- at most
 * `skeletons` of them, which is what the adapter's engine may bind beside
 * the filters, LABEL_IGNORED and the limit; past that, none, and nothing
 * narrows. A cell no label can be -- empty, a run of spaces, a space at an
 * end, a tab -- is not asked: it names nothing.
 *
 * Nothing narrows where a display column is of a kind whose label the
 * engines do not spell as its canonical text -- a boolean, a float, a time,
 * a timestamp -- since its label is not text a statement can read. The
 * label of a row with nothing to show and a blank key, `—`, is read for as
 * itself, a value showing it, and as nothing, a blank key.
 */
export function labelQuery(config: LookupConfig, labels: readonly string[], skeletons: number): LabelQuery {
  const asked = [...new Set(labels)].filter(couldBeLabel)
  const limit = asked.length * config.maxPageSize
  if (!config.display.every((column) => isLookupKeyType(column.type))) return { labels: asked, skeletons: null, limit }
  const read = new Set<string>()
  for (const label of asked) {
    read.add(labelSkeleton(label))
    if (label === NOTHING) read.add('')
  }
  return { labels: asked, skeletons: read.size > skeletons ? null : [...read], limit }
}

/**
 * What each of `labels` names among `found`, the rows `query`'s statement
 * read under the person's filters: once each, in the order given. `one`
 * where exactly one option bears it, `formatLabel`'s label equal to it
 * code point for code point; `none` and `several` likewise; `too-many` for
 * every label asked where the statement read past its limit, since a row
 * it did not read could bear any of them. A row whose key no token can
 * hold is no option, as a page of options leaves it out.
 */
export function labelMatches(config: LookupConfig, labels: readonly string[], query: LabelQuery, found: readonly FoundRow[]): LabelMatch[] {
  const past = found.length > query.limit
  const bearers = new Map<string, Set<string>>()
  if (!past) {
    for (const row of found) {
      const token = tokenFor(row.key)
      if (token === undefined) continue
      const label = labelOf(config, row)
      bearers.set(label, (bearers.get(label) ?? new Set()).add(token))
    }
  }
  const asked = new Set(query.labels)
  return [...new Set(labels)].map((label): LabelMatch => {
    if (!asked.has(label)) return { label, found: 'none' }
    if (past) return { label, found: 'too-many' }
    const tokens = [...(bearers.get(label) ?? [])]
    if (tokens.length === 1) return { label, found: 'one', token: tokens[0] as string }
    return { label, found: tokens.length === 0 ? 'none' : 'several' }
  })
}
