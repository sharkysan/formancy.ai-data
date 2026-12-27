import { describe, expect, test } from 'vitest'
import { atRisk, discards, drillBase, drillOwner, eachOnce, gridOwner, lead, levelOf, unlisted, WORK } from './leave.js'
import type { LeaveRequest, PaneWork } from './leave.js'
import { saidText } from './test-said.js'

/*
 * The one guard over every way of leaving a form (0047), as a table: what
 * each request a person can make in the workspace would discard, and which
 * panes are then at risk. Pure: the suites in workspace.test.tsx and
 * children.test.tsx drive the same table through the page.
 */

/** Every pane a workspace can hold at once: the record's two, and two children's two each. */
const PANES: PaneWork[] = [
  { owner: 'master', renderer: 'react', name: ['Order ', { record: 'k1:1' }], work: 'changed' },
  { owner: 'master', renderer: 'angular', name: ['Order ', { record: 'k1:1' }], work: null },
  { owner: 'lines', renderer: 'react', name: ['Order line ', { record: 'k1:1,1' }], work: 'saving' },
  { owner: 'lines', renderer: 'angular', name: ['Order line ', { record: 'k1:1,1' }], work: 'unknown' },
  { owner: 'staff', renderer: 'react', name: ['New Order'], work: 'changed' },
  { owner: 'staff', renderer: 'angular', name: ['New Order'], work: null },
]

const owners = (request: LeaveRequest): string[] => atRisk(request, PANES).map((pane) => `${pane.owner} ${pane.renderer}`)

describe('what each way of leaving a form discards', () => {
  // The table of 0047: a request that drops the record drops every child
  // section under it, because the children are that record's. A guard that
  // asked only about the record's own panes would let "Open another order"
  // throw away a line someone was typing.
  test.each<LeaveRequest>([
    { kind: 'row', record: 'k1:2' },
    { kind: 'new' },
    { kind: 'close', record: 'k1:1' },
    { kind: 'load', record: 'k1:3' },
    { kind: 'duplicate', record: 'k1:4' },
    { kind: 'change', record: 'k1:4' },
    { kind: 'form', title: 'Customer' },
    { kind: 'history', direction: 'back' },
    { kind: 'history', direction: 'forward' },
    { kind: 'sign-out' },
  ])('$kind drops the record and every child section', (request) => {
    expect(discards(request)).toMatchObject({ owners: 'all', renderers: 'all' })
    expect(owners(request)).toEqual(['master react', 'lines react', 'lines angular', 'staff react'])
  })

  // A child's own row or its New replaces that child's panes and nothing
  // else: asking about the record or about another child would stop a person
  // for work the request leaves alone.
  test('a child row or a new child row drops that child section alone', () => {
    expect(owners({ kind: 'child-row', owner: 'lines', record: 'k1:1,2' })).toEqual(['lines react', 'lines angular'])
    expect(owners({ kind: 'child-new', owner: 'staff', title: 'Order' })).toEqual(['staff react'])
  })

  // A record created in one pane is the detail's from then on: the record's
  // other panes are opened on it and the children are its, so their work is
  // asked about -- and the pane that created it keeps what it holds, newer
  // typing included, so it is never on the list (watched failing with the
  // creating pane listed, which Discard would then have emptied).
  test('a record created in a pane drops the others: the record and its children, or that child', () => {
    expect(owners({ kind: 'created', owner: 'master', record: 'k1:5', by: 'react' })).toEqual(['lines react', 'lines angular', 'staff react'])
    expect(owners({ kind: 'created', owner: 'master', record: 'k1:5', by: 'angular' })).toEqual(['master react', 'lines react', 'lines angular', 'staff react'])
    expect(owners({ kind: 'created', owner: 'lines', record: 'k1:1,3', by: 'react' })).toEqual(['lines angular'])
  })

  // A record's rows saved with it (0155) are its work, drawn by no
  // renderer. A record created in a pane asks nothing about them -- its
  // save carried them, or they are the created record's since (watched
  // failing with them not spared: the created order's own line was asked
  // about, and Discard would have dropped it). Keep my line changes reads
  // the one pane again over what was typed into it, and asks about that
  // pane alone, never the rows it keeps; Load the saved record asks about
  // the rows it lists again, and not the pane it opens, whose notice says
  // the draft goes.
  test("a record's rows saved with it: spared by its create, kept by Keep my line changes, dropped by Load the saved record", () => {
    const rows: PaneWork[] = [
      ...PANES,
      { owner: 'saved_line~saved_order', renderer: null, name: ['Order ', { record: 'k1:1' }, ' with 1 Order line row added'], work: 'changed' },
    ]
    const of = (request: LeaveRequest): string[] => atRisk(request, rows).map((pane) => `${pane.owner} ${String(pane.renderer)}`)
    expect(of({ kind: 'created', owner: 'master', record: 'k1:5', by: 'react' })).toEqual([
      'lines react',
      'lines angular',
      'staff react',
      'saved_line~saved_order null',
    ])
    expect(of({ kind: 'created', owner: 'master', record: 'k1:5', by: 'react', rows: ['saved_line~saved_order'] })).toEqual([
      'lines react',
      'lines angular',
      'staff react',
    ])
    expect(of({ kind: 'keep-rows', owner: 'master', record: 'k1:1', by: 'react' })).toEqual(['master react'])
    expect(of({ kind: 'keep-rows', owner: 'master', record: 'k1:1', by: 'angular' })).toEqual([])
    expect(of({ kind: 'reload-rows', record: 'k1:1', rows: ['saved_line~saved_order'] })).toEqual(['saved_line~saved_order null'])
    // The record read again after an action over it ran (0162): its own panes, and nothing of its children or its rows.
    expect(of({ kind: 'ran', record: 'k1:1', label: 'Close the order' })).toEqual(['master react'])
    expect(lead({ kind: 'keep-rows', owner: 'master', record: 'k1:1', by: 'react' })).toEqual([
      'Reading ',
      { record: 'k1:1' },
      " again in React, to keep its rows' changes, closes these forms:",
    ])
    expect(lead({ kind: 'reload-rows', record: 'k1:1', rows: [] })).toEqual(['Loading ', { record: 'k1:1' }, ' as saved, with its rows, closes these forms:'])
  })

  // Reading the record again after an action ran over it (0162) replaces
  // what its forms hold, and leaves its deletion out where it is: a read
  // does not touch it, so it is never asked about, and Discard never drops
  // its track (watched failing with every renderer's, the deletion's
  // included: "expected [ 'master react', …(2) ] to deeply equal [ 'master
  // react', 'master angular' ]").
  test('the record read again after a run drops its own forms, never its deletion', () => {
    const deleting: PaneWork[] = [
      { owner: 'master', renderer: 'react', name: ['Order ', { record: 'k1:1' }], work: 'changed' },
      { owner: 'master', renderer: 'angular', name: ['Order ', { record: 'k1:1' }], work: 'changed' },
      { owner: 'master', renderer: null, name: ['Order ', { record: 'k1:1' }], work: 'deleting' },
      { owner: 'lines', renderer: 'react', name: ['Order line ', { record: 'k1:1,1' }], work: 'changed' },
    ]
    const of = (request: LeaveRequest): string[] => atRisk(request, deleting).map((pane) => `${pane.owner} ${String(pane.renderer)}`)
    expect(of({ kind: 'ran', record: 'k1:1', label: 'Close the order' })).toEqual(['master react', 'master angular'])
  })

  // What the action's confirmation listed, the person agreed to drop when
  // they ran it: the read after it asks about those forms no more, and
  // about one that holds work only since (watched failing with nothing
  // agreed spared: "expected [ 'master react', 'master angular' ] to
  // deeply equal [ 'master angular' ]").
  test('the record read again after a run asks only about the forms its confirmation did not list', () => {
    const both: PaneWork[] = [
      { owner: 'master', renderer: 'react', name: ['Order ', { record: 'k1:1' }], work: 'changed' },
      { owner: 'master', renderer: 'angular', name: ['Order ', { record: 'k1:1' }], work: 'changed' },
    ]
    const of = (request: LeaveRequest): string[] => atRisk(request, both).map((pane) => `${pane.owner} ${String(pane.renderer)}`)
    expect(of({ kind: 'ran', record: 'k1:1', label: 'Close the order', agreed: ['react'] })).toEqual(['master angular'])
    expect(of({ kind: 'ran', record: 'k1:1', label: 'Close the order', agreed: ['react', 'angular'] })).toEqual([])
  })

  // The open record read again once a change of the chosen records changed
  // it (0176) is the same read: its own forms, never its deletion nor the
  // records grid's request -- which is out, or just answered -- nor what
  // its confirmation listed; and the notice says why it reads (watched
  // failing with the request dropping as a row's does: "expected [ 'master
  // react', …(2) ] to deeply equal [ 'master angular' ]").
  test('the record read again after a change of chosen records drops its own forms, and asks only about those not listed', () => {
    const changing: PaneWork[] = [
      { owner: 'master', renderer: 'react', name: ['Order ', { record: 'k1:1' }], work: 'changed' },
      { owner: 'master', renderer: 'angular', name: ['Order ', { record: 'k1:1' }], work: 'changed' },
      { owner: 'master', renderer: null, name: ['Order ', { record: 'k1:1' }], work: 'deleting' },
      { owner: gridOwner('master'), renderer: null, name: ['Change 2 chosen Order records'], work: 'changing' },
    ]
    const of = (request: LeaveRequest): string[] => atRisk(request, changing).map((pane) => `${pane.owner} ${String(pane.renderer)}`)
    expect(of({ kind: 'changed-chosen', record: 'k1:1', agreed: ['react'] })).toEqual(['master angular'])
    expect(lead({ kind: 'changed-chosen', record: 'k1:1' })).toEqual([
      'Reading ',
      { record: 'k1:1' },
      ' again, since it was changed with the chosen records, closes these forms:',
    ])
  })

  // The renderer switch hides a renderer's forms everywhere on the page,
  // and a hidden form is not mounted: its work goes with it, so it is asked
  // about, in the record and in every child, and the shown renderer's is not.
  test('hiding a renderer drops its forms, in the record and in every child', () => {
    expect(owners({ kind: 'renderer', hides: ['react'], shows: 'Angular' })).toEqual(['master react', 'lines react', 'staff react'])
    expect(owners({ kind: 'renderer', hides: ['angular'], shows: 'React' })).toEqual(['lines angular'])
    expect(owners({ kind: 'renderer', hides: [], shows: 'Both' })).toEqual([])
  })

  // A deletion out, or one that may have been done, is the record's or the
  // child row's work too (0053), drawn by no renderer: what drops its owner
  // asks about it, and hiding a renderer, which drops no record, does not
  // (watched failing with a deletion dropped by every renderer request:
  // hiding React asked about an order's unanswered delete).
  test("a deletion is its owner's work, and no renderer's", () => {
    const deletions: PaneWork[] = [
      ...PANES,
      { owner: 'master', renderer: null, name: ['Order ', { record: 'k1:1' }], work: 'deleting' },
      { owner: 'lines', renderer: null, name: ['Order line ', { record: 'k1:1,1' }], work: 'delete-unknown' },
    ]
    const of = (request: LeaveRequest): string[] => atRisk(request, deletions).map((pane) => `${pane.owner} ${String(pane.renderer)}`)
    expect(of({ kind: 'row', record: 'k1:2' })).toEqual(['master react', 'lines react', 'lines angular', 'staff react', 'master null', 'lines null'])
    expect(of({ kind: 'child-row', owner: 'lines', record: 'k1:1,2' })).toEqual(['lines react', 'lines angular', 'lines null'])
    expect(of({ kind: 'renderer', hides: ['react'], shows: 'Angular' })).toEqual(['master react', 'lines react', 'staff react'])
    expect(of({ kind: 'created', owner: 'lines', record: 'k1:1,3', by: 'react' })).toEqual(['lines angular', 'lines null'])
  })

  // A deletion asked from a grid's row that is not open in the detail is
  // that grid's (0053): what replaces the detail -- another row, New, Load,
  // a record created in a pane -- leaves the records grid where it is, so it
  // asks nothing about its deletion, and only what takes the grid away does:
  // another form, Back or Forward, Sign out. A child's grid goes with its
  // section, so the record's requests ask about it, and its own section's
  // rows do not (watched failing with the row's deletion its detail's work:
  // a record created in New asked about it, and Discard dropped what its
  // answer would have said).
  test("a deletion from a row not open is its grid's, asked about only by what takes the grid away", () => {
    const grids: PaneWork[] = [
      { owner: gridOwner('master'), renderer: null, name: ['Order ', { record: 'k1:8' }], work: 'deleting' },
      { owner: gridOwner('lines'), renderer: null, name: ['Order line ', { record: 'k1:1,3' }], work: 'delete-unknown' },
    ]
    const of = (request: LeaveRequest): string[] => atRisk(request, grids).map((pane) => pane.owner)
    const keeps: LeaveRequest[] = [
      { kind: 'row', record: 'k1:2' },
      { kind: 'new' },
      { kind: 'load', record: 'k1:3' },
      { kind: 'duplicate', record: 'k1:4' },
      { kind: 'change', record: 'k1:4' },
      { kind: 'created', owner: 'master', record: 'k1:5', by: 'react' },
    ]
    for (const request of keeps) expect({ request: request.kind, asks: of(request) }).toEqual({ request: request.kind, asks: [gridOwner('lines')] })
    const takes: LeaveRequest[] = [{ kind: 'form', title: 'Customer' }, { kind: 'history', direction: 'back' }, { kind: 'sign-out' }]
    for (const request of takes)
      expect({ request: request.kind, asks: of(request) }).toEqual({ request: request.kind, asks: [gridOwner('master'), gridOwner('lines')] })
    const leaves: LeaveRequest[] = [
      { kind: 'child-row', owner: 'lines', record: 'k1:1,2' },
      { kind: 'child-new', owner: 'lines', title: 'Order line' },
      { kind: 'created', owner: 'lines', record: 'k1:1,4', by: 'angular' },
      { kind: 'renderer', hides: ['react', 'angular'], shows: 'Both' },
    ]
    for (const request of leaves) expect({ request: request.kind, asks: of(request) }).toEqual({ request: request.kind, asks: [] })
  })

  // Everything stays mounted across a layout or view change, a page, a
  // search and a sort, so none of them can lose a draft and none asks.
  test.each<LeaveRequest>([{ kind: 'layout' }, { kind: 'view' }, { kind: 'page' }, { kind: 'search' }, { kind: 'sort' }])(
    '$kind discards nothing',
    (request) => {
      expect(discards(request)).toBeNull()
      expect(owners(request)).toEqual([])
    },
  )
})

describe("Drill down's levels (0090)", () => {
  /** A workspace in Drill down three levels deep: the record, an order under it, that order's line, and a kept fourth level. */
  const LEVELS: PaneWork[] = [
    { owner: 'master', renderer: 'react', name: ['Employee ', { record: 'k1:1' }], work: 'changed' },
    { owner: 'pg-order-staff~created_by', renderer: 'react', name: ['Order ', { record: 'k1:9' }], work: 'changed' },
    { owner: drillOwner(2, 'pg-order-staff', 'created_by'), renderer: 'react', name: ['Order ', { record: 'k1:4711' }], work: 'changed' },
    { owner: `${drillBase(2)}pg-order-line~order`, renderer: 'angular', name: ['Order line ', { record: 'k1:4711,9' }], work: 'saving' },
    { owner: drillOwner(3, 'pg-order-line', 'order'), renderer: 'react', name: ['Order line ', { record: 'k1:4711,2' }], work: 'changed' },
    { owner: drillOwner(3, 'pg-order-line', 'order'), renderer: 'angular', name: ['Order line ', { record: 'k1:4711,2' }], work: null },
    { owner: gridOwner(`${drillBase(3)}pg-x~y`), renderer: null, name: ['X ', { record: 'k1:1' }], work: 'deleting' },
    { owner: drillOwner(4, 'pg-employee', 'manager'), renderer: 'angular', name: ['Employee ', { record: 'k1:2' }], work: 'unknown' },
  ]
  const named = (request: LeaveRequest): string[] => atRisk(request, LEVELS).map((pane) => `${pane.owner} ${String(pane.renderer)}`)

  // A level's owner says its level, its own panes' and its sections' alike,
  // a grid's deletion included; everything else is the record's, level 1,
  // but for the records grid, which is above every level. Read wrong, a
  // level's work would be dropped with the wrong request, or kept past it.
  test('every owner says its level', () => {
    expect(levelOf('master')).toBe(1)
    expect(levelOf(gridOwner('master'))).toBe(0)
    expect(levelOf('pg-order-line~order')).toBe(1)
    expect(levelOf(gridOwner('pg-order-line~order'))).toBe(1)
    expect(levelOf(drillOwner(3, 'pg-employee', 'manager'))).toBe(3)
    expect(levelOf(`${drillBase(2)}pg-order-line~order`)).toBe(2)
    expect(levelOf(gridOwner(`${drillBase(12)}pg-order-line~order`))).toBe(12)
    // A form id that merely starts like one is not a level's.
    expect(levelOf('drill-down~x')).toBe(1)
  })

  // A form may be called `drill-3`: a form id is lower case, digits, `.`,
  // `_` and `-`. Its section at level 1 is owned as `drill-3~order`, which
  // read as level 3 would keep that section's typing past going down from
  // level 1 and 2, and drop it with going down from level 2 (watched
  // failing: level 3). The same form further down is still its level's.
  test("a section of a form whose id spells a level's is level 1", () => {
    expect(levelOf('drill-3~order')).toBe(1)
    expect(levelOf(gridOwner('drill-3~order'))).toBe(1)
    expect(levelOf(drillOwner(2, 'drill-3', 'order'))).toBe(2)
    expect(levelOf(`${drillBase(2)}drill-3~order`)).toBe(2)
    expect(levelOf(gridOwner(`${drillBase(4)}drill-3~order`))).toBe(4)
  })

  // Going down from a level replaces the levels below it and nothing else:
  // the record, the level gone down from and its sections keep their work.
  // A guard that asked about them would stop a person for nothing; one that
  // skipped the levels below would drop a line someone typed into without a
  // word (watched failing: no such request).
  test('going down from a level drops every level below it, and nothing at or above it', () => {
    expect(discards({ kind: 'drill', below: 2, record: 'k1:4711,3', title: 'Order line' })).toEqual({ owners: { deeperThan: 2 }, renderers: 'all' })
    expect(named({ kind: 'drill', below: 2, record: 'k1:4711,3', title: 'Order line' })).toEqual([
      `${drillOwner(3, 'pg-order-line', 'order')} react`,
      `${gridOwner(`${drillBase(3)}pg-x~y`)} null`,
      `${drillOwner(4, 'pg-employee', 'manager')} angular`,
    ])
    expect(named({ kind: 'drill', below: 1, record: null, title: 'Order' })).toEqual([
      `${drillOwner(2, 'pg-order-staff', 'created_by')} react`,
      `${drillBase(2)}pg-order-line~order angular`,
      `${drillOwner(3, 'pg-order-line', 'order')} react`,
      `${gridOwner(`${drillBase(3)}pg-x~y`)} null`,
      `${drillOwner(4, 'pg-employee', 'manager')} angular`,
    ])
    expect(named({ kind: 'drill-delete', below: 3, record: 'k1:4711,2' })).toEqual([`${drillOwner(4, 'pg-employee', 'manager')} angular`])
  })

  // Going up shows another level and drops nothing: every level stays
  // mounted, as every lane does for a layout or a view.
  test('going up a level drops nothing', () => {
    expect(discards({ kind: 'level' })).toBeNull()
    expect(named({ kind: 'level' })).toEqual([])
  })

  // What drops the record drops every level under it, as it drops its
  // child sections: they are that record's. A child section's own row
  // keeps to that section, at level 1 and at every level.
  test('the record and a section keep their old reach', () => {
    expect(named({ kind: 'row', record: 'k1:2' })).toHaveLength(LEVELS.filter((pane) => pane.work !== null).length)
    expect(named({ kind: 'child-row', owner: `${drillBase(2)}pg-order-line~order`, record: 'k1:4711,9' })).toEqual([
      `${drillBase(2)}pg-order-line~order angular`,
    ])
  })
})

describe('what a confirmation lists of the forms it drops (0053, 0162, 0174)', () => {
  const react: PaneWork = { owner: 'master', renderer: 'react', name: ['Order ', { record: 'k1:1' }], work: 'changed' }
  const angular: PaneWork = { owner: 'master', renderer: 'angular', name: ['Order ', { record: 'k1:1' }], work: 'changed' }
  const level: PaneWork = { owner: drillOwner(3, 'pg-order', 'order'), renderer: 'react', name: ['Order ', { record: 'k1:1' }], work: 'changed' }

  // The open record's forms and a Drill down level's are gathered from
  // two asks that can name one form twice -- the level that holds the open
  // record -- and the list says each once, in the order first named; one
  // form is its owner and its renderer, whatever its work has become since
  // (watched failing with each form kept however often it was named:
  // "expected [ { owner: 'master', …(3) }, …(2) ] to deeply equal [ {
  // owner: 'master', …(3) }, { …(4) } ]").
  test('names each form once, in the order first named', () => {
    expect(eachOnce([react, level, { ...react, work: 'saving' }])).toEqual([react, level])
  })

  // What was typed into since the question was asked is named before
  // anything is sent: a form at risk now that the list did not name; one
  // it named, typed into further, is what the person already agreed to
  // drop (watched failing with every form at risk asked again: "expected
  // true to be false").
  test('asks again only for a form it did not name', () => {
    expect(unlisted([react], [react])).toBe(false)
    expect(unlisted([{ ...react, work: 'saving' }], [react])).toBe(false)
    expect(unlisted([react, angular], [react])).toBe(true)
    expect(unlisted([], [react])).toBe(false)
  })
})

describe('what the notice says', () => {
  // The lead names what was asked for, so the person can tell which press
  // they are being asked about: "closes these forms" alone would not say.
  test('names the target of each request', () => {
    const text = (request: LeaveRequest) => saidText(lead(request))
    expect(text({ kind: 'row', record: 'k1:1004' })).toBe('Opening 1004 closes these forms:')
    expect(text({ kind: 'new' })).toBe('Starting a new record closes these forms:')
    expect(text({ kind: 'close', record: 'k1:1004' })).toBe('Closing 1004 closes these forms:')
    expect(text({ kind: 'close', record: null })).toBe('Closing the new record closes these forms:')
    expect(text({ kind: 'load', record: 'k1:1999' })).toBe('Loading 1999 closes these forms:')
    expect(text({ kind: 'duplicate', record: 'k1:1004' })).toBe('Copying 1004 into a new record closes these forms:')
    expect(text({ kind: 'change', record: 'k1:1,7,2026-01-01' })).toBe('Starting the next version of 1, 7, 2026-01-01 closes these forms:')
    expect(text({ kind: 'form', title: 'Customer' })).toBe('Opening Customer closes these forms:')
    expect(text({ kind: 'history', direction: 'back' })).toBe('Going back closes these forms:')
    expect(text({ kind: 'history', direction: 'forward' })).toBe('Going forward closes these forms:')
    expect(text({ kind: 'sign-out' })).toBe('Signing out closes these forms:')
    expect(text({ kind: 'child-row', owner: 'lines', record: 'k1:1003,4' })).toBe('Opening 1003, 4 closes these forms:')
    expect(text({ kind: 'child-new', owner: 'lines', title: 'Order line' })).toBe('Starting a new Order line closes these forms:')
    expect(text({ kind: 'renderer', hides: ['react'], shows: 'Angular' })).toBe('Showing Angular closes these forms:')
    expect(text({ kind: 'created', owner: 'master', record: 'k1:7', by: 'angular' })).toBe('Opening 7, just created in Angular, closes these forms:')
    expect(text({ kind: 'drill', below: 1, record: 'k1:1003,4', title: 'Order line' })).toBe('Opening 1003, 4 closes these forms:')
    expect(text({ kind: 'drill', below: 1, record: null, title: 'Order line' })).toBe('Starting a new Order line closes these forms:')
    expect(text({ kind: 'drill-delete', below: 2, record: 'k1:1003,4' })).toBe('Deleting 1003, 4 closes these forms:')
  })

  // Each kind of unsaved work in its own words: a save the server has not
  // answered and one that may have been stored are not "changes", and
  // discarding them is not the same loss; nor is a change of chosen
  // records out, or one that may have been made (0176), a deletion; nor a
  // page of a file's lines out, or lines that may have been created (0185).
  test('says each kind of work in its own sentence', () => {
    expect(WORK).toEqual({
      changed: 'changes that are not saved.',
      saving: 'a save the server has not answered yet.',
      unknown: 'a save that may have been stored, not yet checked.',
      deleting: 'a deletion the server has not answered yet.',
      'delete-unknown': 'a deletion that may have been done, not yet checked.',
      running: 'an action the server has not answered yet.',
      'run-unknown': 'an action that may have run, not yet checked.',
      changing: 'a change the server has not answered yet.',
      'change-unknown': 'a change that may have been made, not yet checked.',
      creating: 'a page of lines the server has not answered yet.',
      'create-unknown': 'lines that may have been created, not yet checked.',
    })
  })
})
