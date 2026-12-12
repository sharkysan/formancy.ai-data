/*
 * A lookup filled by its label (0184), written once for both adapters'
 * `lookups-labels.integration.test.ts`.
 *
 * Each suite creates LABEL_TABLE and a table referring to it, in a schema
 * of its own, as the fixture's owner, in its engine's DDL: a firm keyed by
 * its tenant and its number, whose name is held under a collation that is
 * blind to case and accents -- `Latin1_General_100_CI_AI` on SQL Server, a
 * nondeterministic ICU collation at strength one on PostgreSQL -- and whose
 * city is held under the database's. Where a statement compared a label
 * under the column's collation, `Müller AG`, `Muller AG` and `MÜLLER AG`
 * would be one firm, and none of them would be found once. It inserts
 * LABEL_ROWS, generates a form over the referring table with a lookup that
 * shows the name and the city, and asks the adapter's `byLabel` for each
 * case's labels under the tenant's filter, expecting each case's answers.
 * Each statement compares a row's skeleton -- its values run together,
 * what a label leaves out or adds taken out -- in code points, PostgreSQL's
 * under "C" and SQL Server's under a binary collation, so both read the
 * same rows, and a page near its bound answers alike.
 * Outside every scope another suite discovers, so no other suite sees it.
 */

/** Where each suite creates the firms a label names, and what it calls the table and the key referring to them. */
export const LABEL_TABLE = { schema: 'labels', name: 'firm', use: 'firm_use', foreignKey: 'fk_firm_use_firm' } as const

/** A firm as each suite inserts it: tenant, number, name and city, NULL where a value is missing. */
export type LabelRow = readonly [tenant: number, firmNo: number, name: string | null, city: string | null]

/** The firms, tenant 1's but the last. */
export const LABEL_ROWS: readonly LabelRow[] = [
  // Three firms a case- and accent-blind collation holds equal.
  [1, 1, 'Müller AG', 'Bern'],
  [1, 2, 'Muller AG', 'Bern'],
  [1, 3, 'MÜLLER AG', 'Bern'],
  // Two whose names are cleaned to one label: a run of spaces, a leading one.
  [1, 4, 'Acme  AG', 'Zürich'],
  [1, 5, ' Acme AG', 'Zürich'],
  // A firm with no city, whose label is its name alone.
  [1, 6, 'Solo', null],
  // A firm with nothing to show, labelled by its key.
  [1, 7, null, null],
  // Two whose values hold the separator, so their labels are one.
  [1, 8, 'A · B', 'C'],
  [1, 9, 'A', 'B · C'],
  // Two whose names hold a tab and an ideographic space, which a label
  // shows as a space.
  [1, 10, `Tab${String.fromCodePoint(0x09)}AG`, 'Bern'],
  [1, 11, `Wide${String.fromCodePoint(0x3000)}AG`, 'Bern'],
  // Another tenant's.
  [2, 1, 'Fremd AG', 'Bern'],
]

/** What `byLabel` answers for one label: the key of the one firm bearing it, or that none, several or too many could. */
export type LabelAnswer =
  | { readonly label: string; readonly found: 'one'; readonly key: readonly [tenant: string, firmNo: string] }
  | { readonly label: string; readonly found: 'none' | 'several' | 'too-many' }

/** A case: whose filter the labels are asked under, the lookup's page size where it is not the default, and the answers, in the order asked. */
export interface LabelParity {
  readonly tenant: '1' | '2'
  readonly maxPageSize?: number
  readonly labels: readonly string[]
  readonly answers: readonly LabelAnswer[]
}

/**
 * Each case, by name. The statement reads the rows whose skeleton is a
 * label's, code point for code point, and data-core decides which of
 * those bears the label, so both engines answer alike whatever the
 * columns' collations.
 */
export const LABEL_PARITY = {
  // A collation that folds case and accents would make these one firm, or
  // none: each is the one that bears its label, and a spelling no firm
  // bears is none.
  'case and accents a collation folds': {
    tenant: '1',
    labels: ['Müller AG · Bern', 'MÜLLER AG · Bern', 'Muller AG · Bern', 'muller ag · bern'],
    answers: [
      { label: 'Müller AG · Bern', found: 'one', key: ['1', '1'] },
      { label: 'MÜLLER AG · Bern', found: 'one', key: ['1', '3'] },
      { label: 'Muller AG · Bern', found: 'one', key: ['1', '2'] },
      { label: 'muller ag · bern', found: 'none' },
    ],
  },
  // A run of spaces and a leading one are cleaned out of a label, so two
  // firms bear `Acme AG · Zürich`; a cell holding the run is no label, and
  // no database is asked about it; and one with a space missing has the
  // two firms' skeleton, which the statement reads them for, and is the
  // label of neither.
  'whitespace a label cleans': {
    tenant: '1',
    labels: ['Acme AG · Zürich', 'Acme  AG · Zürich', 'AcmeAG · Zürich'],
    answers: [
      { label: 'Acme AG · Zürich', found: 'several' },
      { label: 'Acme  AG · Zürich', found: 'none' },
      { label: 'AcmeAG · Zürich', found: 'none' },
    ],
  },
  // A NULL value is left out of a label, and a firm with nothing to show
  // is labelled by its key.
  'a missing value, and a firm labelled by its key': {
    tenant: '1',
    labels: ['Solo', '1 · 7'],
    answers: [
      { label: 'Solo', found: 'one', key: ['1', '6'] },
      { label: '1 · 7', found: 'one', key: ['1', '7'] },
    ],
  },
  // A tab and an ideographic space are shown as a space, and named so.
  'a value holding a tab or a wide space': {
    tenant: '1',
    labels: ['Tab AG · Bern', 'Wide AG · Bern'],
    answers: [
      { label: 'Tab AG · Bern', found: 'one', key: ['1', '10'] },
      { label: 'Wide AG · Bern', found: 'one', key: ['1', '11'] },
    ],
  },
  // Values that hold the separator make one label of two firms.
  'a value holding the separator': {
    tenant: '1',
    labels: ['A · B · C'],
    answers: [{ label: 'A · B · C', found: 'several' }],
  },
  // Another tenant's firm is no option of this tenant's, and is its own.
  "another tenant's firm": {
    tenant: '1',
    labels: ['Fremd AG · Bern'],
    answers: [{ label: 'Fremd AG · Bern', found: 'none' }],
  },
  'a firm of its own tenant': {
    tenant: '2',
    labels: ['Fremd AG · Bern'],
    answers: [{ label: 'Fremd AG · Bern', found: 'one', key: ['2', '1'] }],
  },
  // Only rows of a label's skeleton, code point for code point, count
  // against its bound: one firm's is `MüllerAGBern`, though a collation
  // blind to case and accents finds three, past a page size of one.
  'a bound only the skeleton as it is counts against': {
    tenant: '1',
    maxPageSize: 1,
    labels: ['Müller AG · Bern'],
    answers: [{ label: 'Müller AG · Bern', found: 'one', key: ['1', '1'] }],
  },
  // Three firms have the skeletons of `Acme AG · Zürich` and `Solo`, past
  // the two labels' bound of one each: every label asked is too many to
  // tell, even `Solo`, which one firm bears.
  'more firms of the skeletons than the bound': {
    tenant: '1',
    maxPageSize: 1,
    labels: ['Acme AG · Zürich', 'Solo'],
    answers: [
      { label: 'Acme AG · Zürich', found: 'too-many' },
      { label: 'Solo', found: 'too-many' },
    ],
  },
} as const satisfies Record<string, LabelParity>

export type LabelCase = keyof typeof LABEL_PARITY
