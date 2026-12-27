import { EDGE_VALUES } from './values.js'

/*
 * What a list of a form's records shows on both engines (0044), written once
 * for both adapters' `list.integration.test.ts`.
 *
 * Each suite starts its own fixture and inserts LIST_ROWS as the owner:
 * tenant 1 customers beside the fixture's own customer 1001, whose names hold
 * the characters LIKE reads as patterns and whose credit limits include NULLs;
 * and orders of both tenants with lines. Then it lists them through its
 * adapter, from requests `planList` builds over bindings generated from what
 * discovery reports, as tenant 1's clerk, and expects what is below.
 *
 * Keys are compared in order where the order is the point. Every order here
 * is numeric, so it is one order on both engines: text order is each
 * engine's collation, which the adapters say rather than hide (0012).
 */

/** The orders the suites list lines of: the fixture's own, another of tenant 1's, and one of tenant 2's. */
const OURS = EDGE_VALUES.beyondSafeInteger
const SECOND = '9007199254740995'
const THEIRS = '9007199254740994'

/** The rows each list suite inserts as the fixture's owner, before it lists anything. */
export const LIST_ROWS = {
  /** Tenant 1's customers beside the fixture's 1001: `customer_no`, `name`, `credit_limit` (null is NULL). */
  customers: [
    ['2001', '100% Cotton', '50.00'],
    ['2002', '100 Percent', null],
    ['2003', 'A_B Trading', '50.00'],
    ['2004', 'AxB Trading', '-1.00'],
    ['2005', '[x] Labs', null],
    ['2006', 'x Labs', '0.01'],
  ],
  /** Orders beside the fixture's tenant-1 order: `id`, `tenant_id`, customer 1001 of that tenant. */
  orders: [
    [SECOND, '1'],
    [THEIRS, '2'],
  ],
  /** Lines beside the fixture's line 1 of its order: `order_id`, `line_no`. */
  lines: [
    [SECOND, '1'],
    [SECOND, '2'],
    [THEIRS, '1'],
  ],
} as const

/** Tenant 1's customers in key order, by customer_no: the fixture's 1001 and every inserted one. */
const KEY_ORDER = ['1001', '2001', '2002', '2003', '2004', '2005', '2006']

/**
 * The shared expectations, by case. `listCase(name)` is each one's id.
 *
 * - `pages`: tenant 1's customers in key order, three to a page, each page
 *   asked for after the one before's `next` (0108), with whether more
 *   follow -- and a page after the last row, which is empty with no more.
 * - `search`: `%`, `_` and `[x]` match themselves: `100%` is not "100 and
 *   anything", `A_B` not "A, a character, B", and `[x]` not SQL Server's
 *   character class, which would find "x Labs".
 * - `nulls`: sorted by the nullable credit_limit, NULLs come last whichever
 *   the direction -- where PostgreSQL alone puts them first descending and
 *   SQL Server alone first ascending -- and ties are broken by the key.
 * - `order`: sorted by the NOT NULL customer_no, descending: one order, from
 *   a statement that spells no NULL placement for it.
 * - `parent`: a line list narrowed to one of tenant 1's orders holds its lines
 *   alone; narrowed to tenant 2's order, it holds none, because a parent adds
 *   no permission.
 * - `through`: tenant 1's line list holds the lines of tenant 1's orders and
 *   none of tenant 2's, though `order_line` has no tenant column (0043).
 * - `read`: every row listed, customer and line, is exactly what a read by
 *   its token returns, and a page carries the description of the table its
 *   own statement read, the one `describe` reads (0041).
 * - `text-parent`: a customer list narrowed to a country, a lookup over a
 *   `char(2)` foreign key, holds the customers of that country; the value is
 *   bound and compared with the database's equality, the foreign key's own,
 *   so a token spelled in another case finds them where the column's
 *   collation folds case -- the fixture's on SQL Server -- and none where it
 *   does not, PostgreSQL's default. Either way it narrows within the rows the
 *   person may read.
 * - `after`: a page continues after the row the page before ended with
 *   (0108). Walked a page of two at a time under each of `sorts` -- NULLs
 *   last both ways, a mixed direction, text in each engine's collation --
 *   the pages are the one page of every row, in its order, row for row. A
 *   customer inserted before where the next page starts, or deleted there,
 *   leaves the next page what it was, where an offset would show a row
 *   again or skip one. A page after the row the page before ended with,
 *   once that row is deleted, has no place to start and is refused; so is
 *   one after tenant 2's customer, which tenant 1 may not read, though it
 *   is there.
 * - `place`: a page asked for by how many rows come before it (0236) is the
 *   one a walk reaches there: the pages of `pages`, one that starts within
 *   one of them, the last row alone, and none past it -- and under each of
 *   `after`'s orders the rows at that place of the one page of every row.
 *   It goes on by its `next`, as a page after a row does.
 * - `count`: how many rows a list holds (0236) is how many its pages show:
 *   tenant 1's customers with nothing narrowed and under a search and a
 *   filter; its lines, of its orders alone, and of one order; and none of
 *   tenant 2's order. Counted to `atMost`, it is that and no more, so one
 *   past a bound says there are more. It carries the table as `describe`
 *   reads it, as a page does.
 * - `collated`: a table the suite creates, whose `label` is a varchar under
 *   the database's collation -- SQL_Latin1_General_CP1_CI_AS on SQL Server,
 *   which orders a varchar by that collation's own rules and an nvarchar
 *   by Unicode's, as `co-op` and `coo` tell apart -- walked a label at a
 *   time, is the one page of every label, in its order.
 * - `key`: a table the suite creates, whose key is a unique NOT NULL
 *   column, lists in key order; once the column is made nullable and holds a
 *   NULL, and again once its unique key is dropped and a key value is
 *   inserted twice, a page decided over its own statement's description is
 *   refused (0044), though a read by token still is not.
 * - `label`: a table pair the suite creates, a child naming its parent by a
 *   text key, listed by the lookup's label (0136): the parent's name, read
 *   under the lookup's filter -- tenant 1's parents alone -- so a child of
 *   tenant 2's parent sorts among the children that show no label, after
 *   every name both ways, by its key; and the same order page after page,
 *   each one row after the one before. The names order alike under any
 *   collation. The key is matched exactly: under a case-insensitive
 *   collation -- the parity fixture's ICU one on PostgreSQL, the
 *   database's on SQL Server -- the foreign key relates a child naming `c`
 *   to `C`, and that child shows no label, so it sorts among the NULLs.
 * - `related`: over the `label` case's tables, a condition on what the
 *   lookup shows (0139) finds the children whose parent, found as the
 *   label is, holds it: the key matched exactly, so the child naming `c`
 *   is found by no condition on `C`'s name, and under the lookup's filter,
 *   so tenant 2's parent's name finds nothing.
 */
export const LIST_PARITY = {
  pages: {
    size: 3,
    /** Each page asked for after the `next` of the one before it, the first after none. */
    pages: [
      { keys: KEY_ORDER.slice(0, 3), hasMore: true },
      { keys: KEY_ORDER.slice(3, 6), hasMore: true },
      { keys: KEY_ORDER.slice(6), hasMore: false },
    ],
    /** The key of the last row, `tenant_id` and `customer_no`: a page after it is empty, with no more. */
    afterLast: { key: ['1', '2006'], keys: [], hasMore: false },
  },
  after: {
    size: 2,
    sorts: [
      [{ field: 'customer_no', direction: 'asc' }],
      [{ field: 'customer_no', direction: 'desc' }],
      [{ field: 'credit_limit', direction: 'asc' }],
      [{ field: 'credit_limit', direction: 'desc' }],
      [
        { field: 'active', direction: 'asc' },
        { field: 'credit_limit', direction: 'desc' },
      ],
      [{ field: 'name', direction: 'asc' }],
      [{ field: 'name', direction: 'desc' }],
    ],
    /** A customer of tenant 1 between 1001 and 2001 in key order, inserted and deleted around a page; no other case lists it. */
    between: { number: '1500', name: 'Between GmbH' },
    /** Three in key order, then `between` inserted before where the next page starts: the next is what it was. */
    inserted: { first: KEY_ORDER.slice(0, 3), next: KEY_ORDER.slice(3, 6) },
    /** `between` there, three in key order, then `between` deleted: the next starts where the first ended. */
    deleted: { first: ['1001', '1500', '2001'], next: ['2002', '2003', '2004'] },
    /** Two in key order, ending on `between`, then `between` deleted: the page after it is refused. */
    gone: { first: ['1001', '1500'], refused: 'cursor-gone' },
    /** Tenant 2's customer 1001, `tenant_id` and `customer_no`: there, and not one tenant 1 may read. */
    theirs: { key: ['2', '1001'], refused: 'cursor-gone' },
  },
  place: {
    size: 3,
    /** How many rows come before the page, its customers, and whether more follow. */
    pages: [
      { skip: 3, keys: KEY_ORDER.slice(3, 6), hasMore: true },
      { skip: 5, keys: KEY_ORDER.slice(5), hasMore: false },
      { skip: 6, keys: ['2006'], hasMore: false },
      { skip: 7, keys: [], hasMore: false },
    ],
  },
  count: {
    /** What tenant 1's customers are narrowed by, and how many are left. */
    customers: [
      [{}, 7],
      [{ search: '%' }, 1],
      [{ search: 'trading' }, 2],
      [{ filter: [{ field: 'credit_limit', op: 'null' }] }, 2],
      [{ search: 'trading', filter: [{ field: 'credit_limit', op: 'range', from: '0', to: null }] }, 1],
      [{ search: 'nobody is called this' }, 0],
    ],
    /** The order tenant 1's lines are narrowed to, or null, and how many are left. */
    lines: [
      [null, 3],
      [SECOND, 2],
      [THEIRS, 0],
    ],
    /** What seven customers are counted to, and what comes of it. */
    atMost: [
      [1, 1],
      [6, 6],
      [7, 7],
      [8, 7],
    ],
  },
  collated: {
    /** `code`, `label`: hyphens, an apostrophe, a space and a capital, which a word sort and a string sort place apart. */
    rows: [
      ['1', 'coo'],
      ['2', 'co-op'],
      ['3', 'coop'],
      ['4', "co'op"],
      ['5', 'co op'],
      ['6', 'Co-op'],
      ['7', 'cop'],
      ['8', 'co-op'],
    ],
  },
  search: [
    { text: '%', keys: ['2001'] },
    { text: '_', keys: ['2003'] },
    { text: '[x]', keys: ['2005'] },
  ],
  nulls: {
    asc: ['2004', '2006', '2001', '2003', '1001', '2002', '2005'],
    desc: ['1001', '2001', '2003', '2006', '2004', '2002', '2005'],
  },
  order: {
    desc: [...KEY_ORDER].reverse(),
  },
  parent: {
    ours: {
      order: SECOND,
      lines: [
        [SECOND, '1'],
        [SECOND, '2'],
      ],
    },
    theirs: { order: THEIRS, lines: [] },
  },
  through: {
    lines: [
      [OURS, '1'],
      [SECOND, '1'],
      [SECOND, '2'],
    ],
  },
  read: {
    customers: KEY_ORDER,
    lines: [
      [OURS, '1'],
      [SECOND, '1'],
      [SECOND, '2'],
    ],
  },
  'text-parent': {
    field: 'country',
    exact: { record: 'k1:CH', keys: ['1001'] },
    folded: { record: 'k1:ch', keys: { postgres: [], sqlserver: ['1001'] } },
  },
  label: {
    /** The parents, `code`, `name`, `tenant_id`: tenant 2's B is hidden from tenant 1's clerk by the lookup's filter. */
    parents: [
      ['A', 'Alpha', '1'],
      ['B', 'Beta', '2'],
      ['C', 'Gamma', '1'],
    ],
    /** Tenant 1's children, `id`, `parent_code` (null is NULL). */
    children: [
      ['1', 'C'],
      ['2', 'A'],
      ['3', 'B'],
      ['4', null],
    ],
    asc: ['2', '1', '3', '4'],
    desc: ['1', '2', '3', '4'],
    /** A fifth child naming `c`, which the case-insensitive key relates to `C` and no label is shown for. */
    folded: { child: ['5', 'c'], asc: ['2', '1', '3', '4', '5'], desc: ['1', '2', '3', '4', '5'] },
  },
  related: {
    /**
     * Over the label case's tables, a condition on the lookup's `name` and
     * the children it finds, in key order: Gamma's child alone, never the
     * one naming `c`; Beta, hidden by the lookup's filter, finds none,
     * alone or beside Alpha as one of several values (0206), where an `or`
     * with no parentheses would find every child for it.
     */
    found: [
      [{ op: 'contains', text: 'am' }, ['1']],
      [{ op: 'equals', value: 'Alpha' }, ['2']],
      [{ op: 'contains', text: 'et' }, []],
      [{ op: 'any-of', values: ['Alpha', 'Beta'] }, ['2']],
    ],
    /** Two conditions through the lookup, held together: Gamma's child, not Alpha's, which holds the first alone. */
    together: {
      conditions: [
        { op: 'contains', text: 'a' },
        { op: 'contains', text: 'm' },
      ],
      found: ['1'],
    },
    /**
     * A page of one under `first` -- Gamma's child -- and the page after it
     * under `then`, which Gamma does not hold: Alpha's child, since the
     * conditions narrow a page and never the row it continues after.
     */
    after: { first: { op: 'contains', text: 'a' }, page: ['1'], then: { op: 'equals', value: 'Alpha' }, next: ['2'] },
  },
  key: {
    /** `code`, `label`, inserted in this order. */
    rows: [
      ['2', 'two'],
      ['1', 'one'],
    ],
    listed: ['1', '2'],
    refused: 'drift',
  },
} as const

export type ListCase = keyof typeof LIST_PARITY
