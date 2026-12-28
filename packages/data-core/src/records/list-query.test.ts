import { describe, expect, test } from 'vitest'
import { COUNT_BOUND, LIST_PAGE_SIZE } from '../runtime.js'
import { validateCountQuery, validateExportQuery, validateListQuery } from './list-query.js'

/*
 * A list request's body at the boundary (0044). What the text and the page
 * may be is a lookup's, and search.test.ts holds the two to each other; this
 * holds what is a list's own -- the defaults, the order and the parent -- and
 * that nothing else a body carries gets through.
 */
describe('validateListQuery', () => {
  // A grid opening sends almost nothing; what it leaves out is the first
  // page in key order, of the largest page the server serves.
  test('fills what a body leaves out, and returns a fresh query', () => {
    expect(validateListQuery({})).toEqual({ ok: true, query: { search: '', sort: [], parent: null, filter: [], after: null, limit: LIST_PAGE_SIZE } })
    const body = {
      search: ' Muster ',
      sort: [{ field: 'name', direction: 'desc' }],
      parent: { field: 'order', record: 'k1:7' },
      filter: [{ field: 'name', op: 'contains', text: ' AG ' }],
      after: 'c1:9',
      limit: 25,
    }
    const checked = validateListQuery(body)
    expect(checked).toEqual({
      ok: true,
      query: {
        search: 'Muster',
        sort: [{ field: 'name', direction: 'desc' }],
        parent: { field: 'order', record: 'k1:7' },
        filter: [{ field: 'name', op: 'contains', text: 'AG' }],
        after: 'c1:9',
        limit: 25,
      },
    })
    if (checked.ok) {
      expect(checked.query.sort[0]).not.toBe(body.sort[0])
      expect(checked.query.parent).not.toBe(body.parent)
      expect(checked.query.filter[0]).not.toBe(body.filter[0])
    }
    expect(validateListQuery({ parent: null, after: null })).toMatchObject({ ok: true, query: { parent: null, after: null } })
  })

  // A property ignored today is one somebody reads tomorrow: a `filters` or
  // a `columns` in a body must not reach a planner that may one day look.
  // An `offset` is what a list took before it paged by cursor (0108):
  // ignored, a client still sending one would be shown the first page
  // again for every page it asked for. Watched failing with `offset` among
  // the properties.
  test('refuses anything but an object of the seven properties, an offset included', () => {
    for (const body of [null, 'x', [], { filters: [] }, { search: '', columns: ['tenant_id'] }, { offset: 0 }, { offset: 50, limit: 50 }]) {
      expect(validateListQuery(body), JSON.stringify(body)).toMatchObject({ ok: false, code: 'malformed' })
    }
  })

  // The cursor is text the server gave, read against the form by the
  // planner; a number or an object is a client that made one up.
  test('refuses a cursor that is not text', () => {
    for (const after of [0, 50, { key: '7' }, ['c1:7'], true]) {
      expect(validateListQuery({ after }), JSON.stringify(after)).toMatchObject({ ok: false, code: 'malformed' })
    }
  })

  // A page turned to by its number starts after that many rows (0236).
  // None is left out of the query as an absent one is, so that a first page
  // is one query however it is asked for; the most is the bound a count
  // stops at, since a page past it would read every row before it; and
  // beside a cursor there would be two places to start, of which one is
  // ignored.
  test('takes a number of rows to skip up to the bound, and never beside a cursor', () => {
    expect(validateListQuery({ skip: 0 })).toEqual(validateListQuery({}))
    expect(validateListQuery({ skip: 0, after: 'c1:7' })).toEqual(validateListQuery({ after: 'c1:7' }))
    expect(validateListQuery({ skip: 1 })).toMatchObject({ ok: true, query: { skip: 1, after: null } })
    expect(validateListQuery({ skip: COUNT_BOUND, after: null })).toMatchObject({ ok: true, query: { skip: COUNT_BOUND } })
    for (const body of [
      { skip: COUNT_BOUND + 1 },
      { skip: -1 },
      { skip: 1.5 },
      { skip: '50' },
      { skip: null },
      { skip: Number.NaN },
      { skip: 50, after: 'c1:7' },
    ]) {
      expect(validateListQuery(body), JSON.stringify(body)).toMatchObject({ ok: false, code: 'malformed' })
    }
  })

  // The order is spliced into SQL as ASC or DESC by each adapter, so only
  // those two pass; a field named twice would sort by its first mention and
  // ignore the second, which a grid's header would show as the opposite.
  test('refuses an order that is not a list of distinct fields, each asc or desc', () => {
    const sorts: unknown[] = [
      'name',
      { field: 'name', direction: 'asc' },
      [{ field: 'name' }],
      [{ field: 'name', direction: 'ASC' }],
      [{ field: 'name', direction: 'asc; drop table x' }],
      [{ field: '', direction: 'asc' }],
      [{ field: 7, direction: 'asc' }],
      [{ field: 'name', direction: 'asc', nulls: 'first' }],
      [
        { field: 'name', direction: 'asc' },
        { field: 'name', direction: 'desc' },
      ],
      null,
    ]
    for (const sort of sorts) expect(validateListQuery({ sort }), JSON.stringify(sort)).toMatchObject({ ok: false, code: 'malformed' })
  })

  // The parent is a field key and a token, both text, and nothing else: a
  // parent carrying columns or values of its own would be SQL's to read.
  test('refuses a parent that is not exactly a field and a record token', () => {
    expect(validateListQuery({ parent: { field: 'manager', record: null } })).toMatchObject({ ok: true, query: { parent: { field: 'manager', record: null } } })
    for (const parent of [
      'k1:7',
      { field: 'order' },
      { field: 'order', record: 7 },
      { field: '', record: 'k1:7' },
      { field: 'order', record: 'k1:7', column: 'order_id' },
      [],
      { field: 'order', record: undefined },
    ]) {
      expect(validateListQuery({ parent }), JSON.stringify(parent)).toMatchObject({ ok: false, code: 'malformed' })
    }
  })
})

/*
 * An export's body (0079): a list's search, sort and parent, read by the
 * same checks, and nothing else. The server pages the list itself, so an
 * offset or a limit in the body is a caller who thinks it chooses a page.
 */
describe('validateExportQuery', () => {
  // A download from an unsearched grid sends nothing; what it leaves out is
  // every record in key order. The query is the check's own, not the
  // body's: one that handed back the caller's sort array or parent would
  // let whoever still holds the body change what was checked after the
  // check passed.
  test('fills what a body leaves out, and returns a fresh query', () => {
    expect(validateExportQuery({})).toEqual({ ok: true, query: { search: '', sort: [], parent: null, filter: [] } })
    const body = {
      search: ' Muster ',
      sort: [{ field: 'name', direction: 'desc' }],
      parent: { field: 'order', record: 'k1:7' },
      filter: [{ field: 'paid', op: 'null' }],
    }
    const checked = validateExportQuery(body)
    expect(checked).toEqual({
      ok: true,
      query: {
        search: 'Muster',
        sort: [{ field: 'name', direction: 'desc' }],
        parent: { field: 'order', record: 'k1:7' },
        filter: [{ field: 'paid', op: 'null' }],
      },
    })
    if (checked.ok) {
      expect(checked.query.sort[0]).not.toBe(body.sort[0])
      expect(checked.query.parent).not.toBe(body.parent)
    }
  })

  // An offset ignored would be a file that starts where the caller did not
  // ask, and a limit ignored one that ends where they did not expect: both
  // are refused, as anything else is. Watched failing with them ignored.
  test('refuses an offset, a limit and anything else', () => {
    for (const body of [null, [], { offset: 0 }, { limit: 50 }, { search: '', offset: 50, limit: 50 }, { filters: [] }]) {
      expect(validateExportQuery(body), JSON.stringify(body)).toMatchObject({ ok: false, code: 'malformed' })
    }
  })

  // The language names the file's columns (0242), so it is the file's alone:
  // a list has no words of the form's in it. A tag that is none is refused
  // as every route refuses one, never read as no language, which would head
  // a German reader's file in English without a word. Watched failing with
  // it passed on unread.
  test('takes the language its header is in, and refuses one that is no tag', () => {
    expect(validateExportQuery({ language: 'de-CH' })).toEqual({ ok: true, query: { search: '', sort: [], parent: null, filter: [], language: 'de-CH' } })
    for (const language of ['', 'de_CH', null, ['de']])
      expect(validateExportQuery({ language }), JSON.stringify(language)).toMatchObject({ ok: false, code: 'invalid-request' })
    for (const refused of [validateListQuery({ language: 'de' }), validateCountQuery({ language: 'de' })])
      expect(refused).toMatchObject({ ok: false, code: 'malformed' })
  })

  // The search, the sort and the parent mean in a file what they mean in a
  // grid, so they are refused for what a list refuses them for.
  test('refuses a search, a sort or a parent a list refuses', () => {
    expect(validateExportQuery({ search: 'x'.repeat(201) })).toMatchObject({ ok: false, code: 'search-too-long' })
    expect(validateExportQuery({ sort: [{ field: 'name', direction: 'ASC' }] })).toMatchObject({ ok: false, code: 'malformed' })
    expect(validateExportQuery({ parent: 'k1:7' })).toMatchObject({ ok: false, code: 'malformed' })
  })
})

/*
 * A count's body (0236): what a list is narrowed by, read by the same
 * checks, and nothing that says which page or in which order.
 */
describe('validateCountQuery', () => {
  // Counted by another check than the list's, a search trimmed for one and
  // not for the other would say a number the pages do not have.
  test('is a list’s search, parent and filter as a list reads them', () => {
    expect(validateCountQuery({})).toEqual({ ok: true, query: { search: '', parent: null, filter: [] } })
    const body = { search: ' Muster ', parent: { field: 'order', record: 'k1:7' }, filter: [{ field: 'name', op: 'contains', text: ' AG ' }] }
    const listed = validateListQuery(body)
    if (!listed.ok) throw new Error(listed.message)
    const { search, parent, filter } = listed.query
    expect(validateCountQuery(body)).toEqual({ ok: true, query: { search, parent, filter } })
  })

  // A caller who sends an order or a page thinks they change the number.
  test('refuses an order, a page and anything else, and what a list refuses', () => {
    for (const body of [null, 'x', [], { sort: [] }, { after: null }, { skip: 0 }, { limit: 50 }, { offset: 0 }, { filters: [] }, { parent: 'k1:7' }]) {
      expect(validateCountQuery(body), JSON.stringify(body)).toMatchObject({ ok: false, code: 'malformed' })
    }
    expect(validateCountQuery({ search: 'x'.repeat(201) })).toMatchObject({ ok: false, code: 'search-too-long' })
  })
})
