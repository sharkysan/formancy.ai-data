import { describe, expect, test } from 'vitest'
import { READER_ACCESS, WRITER_ACCESS } from './access.js'
import { ACTION_PARITY } from './actions.js'
import type { ActionCase } from './actions.js'
import { BROWSE_PARITY } from './browse.js'
import type { BrowseCase } from './browse.js'
import { CASCADE_PARITY } from './cascades.js'
import type { CascadeCase } from './cascades.js'
import { CHECK_LIST_PARITY } from './check-lists.js'
import type { ListedCase } from './check-lists.js'
import { COLUMN_FILTER_PARITY } from './column-filters.js'
import type { ColumnFilterCase } from './column-filters.js'
import {
  ACTION_ON_NULL_CASE,
  actionCase,
  browseCase,
  cascadeCase,
  columnFilterCase,
  covers,
  declineCase,
  defaultCase,
  deleteCase,
  displayCase,
  driftingCase,
  edgeCase,
  exportCase,
  filterCase,
  labelCase,
  linesCase,
  listCase,
  listedCase,
  narrowCase,
  pickCase,
  MODEL_CASES,
  refusalCase,
  sharedCases,
  shipmentCase,
  stampCase,
  temporalCase,
  THROUGH_CASES,
  throughCase,
  UPDATE_RECREATED_CASE,
  uuidCase,
  saveCase,
  versionCase,
} from './cases.js'
import { DECLINE_PARITY } from './declines.js'
import type { DeclineCase } from './declines.js'
import { DEFAULT_PARITY } from './defaults.js'
import type { DefaultCase } from './defaults.js'
import { DELETE_PARITY } from './deletes.js'
import type { DeleteCase } from './deletes.js'
import { sharedDrifting } from './drifting.js'
import { EXPORT_PARITY } from './exports.js'
import type { ExportCase } from './exports.js'
import * as fixtures from './index.js'
import { LABEL_PARITY } from './labels.js'
import type { LabelCase } from './labels.js'
import { LINES_PARITY } from './lines.js'
import type { LinesCase } from './lines.js'
import { LIST_PARITY } from './lists.js'
import type { ListCase } from './lists.js'
import { FIXTURE_MODEL } from './model.js'
import { NARROW_PARITY } from './narrowings.js'
import type { NarrowCase } from './narrowings.js'
import { PICK_PARITY } from './picks.js'
import type { PickCase } from './picks.js'
import { DISPLAY_PARITY, FILTER_PARITY, REFUSAL_PARITY, TEMPORAL_PARITY } from './parity.js'
import type { RefusalParityCase } from './parity.js'
import { SAVE_PARITY } from './saves.js'
import type { SaveCase } from './saves.js'
import { STAMP_PARITY } from './stamps.js'
import type { StampCase } from './stamps.js'
import { UUID_PARITY } from './uuid.js'
import type { UuidCase } from './uuid.js'
import { VERSION_PARITY } from './chains.js'
import type { VersionCase } from './chains.js'
import { EDGE_VALUES, FIRST_SHIPMENT, SECOND_SHIPMENT } from './values.js'

/**
 * The universe of shared cases and the declaration a test makes with
 * `covers()` (0035). The release report shows every id `sharedCases()`
 * returns on both engines, and fails a run where one is missing or failed;
 * these hold the universe to the shared data and the declaration to the
 * universe.
 */

/**
 * Each table of shared expectations this package exports, and the ids it
 * contributes to `sharedCases()`: the cases are derived from these, so a
 * table that contributed none would be expectations no report shows.
 */
const FAMILIES: Readonly<Record<string, readonly string[]>> = {
  FILTER_PARITY: FILTER_PARITY.map(filterCase),
  DISPLAY_PARITY: Object.keys(DISPLAY_PARITY).map(displayCase),
  TEMPORAL_PARITY: (Object.keys(TEMPORAL_PARITY) as (keyof typeof TEMPORAL_PARITY)[]).map(temporalCase),
  REFUSAL_PARITY: (Object.keys(REFUSAL_PARITY) as RefusalParityCase[]).map(refusalCase),
  EDGE_VALUES: (Object.keys(EDGE_VALUES) as (keyof typeof EDGE_VALUES)[]).map(edgeCase),
  FIRST_SHIPMENT: [shipmentCase('first')],
  SECOND_SHIPMENT: [shipmentCase('second')],
  DRIFTING: sharedDrifting().map((entry) => driftingCase(entry.name)),
  THROUGH_CASES: THROUGH_CASES.map(throughCase),
  LIST_PARITY: (Object.keys(LIST_PARITY) as ListCase[]).map(listCase),
  DELETE_PARITY: (Object.keys(DELETE_PARITY) as DeleteCase[]).map(deleteCase),
  UPDATE_RECREATED: [UPDATE_RECREATED_CASE],
  CASCADE_PARITY: (Object.keys(CASCADE_PARITY) as CascadeCase[]).map(cascadeCase),
  UUID_PARITY: (Object.keys(UUID_PARITY) as UuidCase[]).map(uuidCase),
  EXPORT_PARITY: (Object.keys(EXPORT_PARITY) as ExportCase[]).map(exportCase),
  LINES_PARITY: (Object.keys(LINES_PARITY) as LinesCase[]).map(linesCase),
  LABEL_PARITY: (Object.keys(LABEL_PARITY) as LabelCase[]).map(labelCase),
  PICK_PARITY: (Object.keys(PICK_PARITY) as PickCase[]).map(pickCase),
  NARROW_PARITY: (Object.keys(NARROW_PARITY) as NarrowCase[]).map(narrowCase),
  BROWSE_PARITY: (Object.keys(BROWSE_PARITY) as BrowseCase[]).map(browseCase),
  COLUMN_FILTER_PARITY: (Object.keys(COLUMN_FILTER_PARITY) as ColumnFilterCase[]).map(columnFilterCase),
  VERSION_PARITY: (Object.keys(VERSION_PARITY) as VersionCase[]).map(versionCase),
  DEFAULT_PARITY: (Object.keys(DEFAULT_PARITY) as DefaultCase[]).map(defaultCase),
  STAMP_PARITY: (Object.keys(STAMP_PARITY) as StampCase[]).map(stampCase),
  CHECK_LIST_PARITY: (Object.keys(CHECK_LIST_PARITY) as ListedCase[]).map(listedCase),
  DECLINE_PARITY: (Object.keys(DECLINE_PARITY) as DeclineCase[]).map(declineCase),
  SAVE_PARITY: (Object.keys(SAVE_PARITY) as SaveCase[]).map(saveCase),
  ACTION_PARITY: (Object.keys(ACTION_PARITY) as ActionCase[]).map(actionCase),
  ACTION_ON_NULL: [ACTION_ON_NULL_CASE],
  // The comparators' models, through the cases that hold an adapter to them.
  FIXTURE_MODEL: [MODEL_CASES.owner, MODEL_CASES.structure, MODEL_CASES.restricted, MODEL_CASES.described],
  READER_ACCESS: [MODEL_CASES.readerAccess],
  WRITER_ACCESS: [MODEL_CASES.writerAccess],
  FIXTURE_ROUTINES: [MODEL_CASES.routines, MODEL_CASES.routineAccess],
}

/** Exports that are not shared expectations, each with why. */
const NOT_CASES: Readonly<Record<string, string>> = {
  READER: 'a principal the fixture creates',
  WRITER: 'a principal the fixture creates',
  SQLSERVER_DATABASE: 'where the SQL Server fixture is loaded',
  POSTGRES_IMAGE: 'an image, which the report lists from the run',
  SQLSERVER_IMAGE: 'an image, which the report lists from the run',
  DEFAULT_IMAGES: 'the images, which the report lists from the run',
  MATRIX_IMAGES: 'the images the adapter suites run on, a CI leg each (0067), which the report holds the run to',
  IMAGES_VARIABLE: 'the variable a run is told its images by',
  VERSION_FACTS: 'what the versions of one engine disagree on, each asserted on every leg by the test it names (0067)',
  FIXTURE_SCOPE: 'a discovery scope',
  PARITY_SCOPE: 'a discovery scope',
  ROUTINE_SCOPE: 'a discovery scope',
  MODEL_CASES: 'the ids themselves',
  UPDATE_RECREATED_CASE: "the id of UPDATE_RECREATED's case",
  ACTION_ON_NULL_CASE: "the id of ACTION_ON_NULL's case",
  SIZED_CUSTOMERS: "what the sized table is generated from (0034); what a lookup on it reads is sizedRowsRead()'s, a function",
  FIXTURE_CUSTOMERS: "the fixture's own customers, which the sized table holds beside the generated ones",
  SIZED_CHUNK_ROWS: 'how many rows one statement of the sized load carries',
  LIST_ROWS: "the rows the list suites insert; what a list shows of them is LIST_PARITY's",
  UUID_ROWS: "the rows the uuid suites insert; what the suites show of them is UUID_PARITY's",
  COLUMN_FILTER_ROWS: "what the list suites give the rows they filter; what a filter narrows them to is COLUMN_FILTER_PARITY's",
  COLUMN_FILTER_TENANT: "the tenant of COLUMN_FILTER_ROWS' shipments, whose clerk lists them",
  EXPORT_ROWS:
    "the customers the server's export suite inserts, each with the cell a file writes for its name; a file's text is data-core's, the same on both engines once EXPORT_PARITY's values are",
  LINES_TABLE: "where the lines suites create the twin of sales.shipment a file is read back into; what it holds then is LINES_PARITY's",
  LINES_POLICY: "who may do what with the lines suites' shipment forms; what a file read back writes is LINES_PARITY's",
  LABEL_TABLE: "where the label suites create the firms a label names; what a label names among them is LABEL_PARITY's",
  LABEL_ROWS: "the firms the label suites insert; what a label names among them is LABEL_PARITY's",
  PICK_CUSTOMERS: "the customers the pick suites insert beside the fixture's own; what a lookup offers of them is PICK_PARITY's",
  NARROWED_TOWN: "the town lookup the narrowing suites generate; what it offers is NARROW_PARITY's",
  NARROW_TOWNS: "tenant 1's towns of parity.town, by name; what a narrowed lookup offers of them is NARROW_PARITY's",
  DELIVERIES: "the fixture's delivery keys, which UUID_PARITY's cases name",
  PARITY_CASCADES: "the keys CASCADE_PARITY's policy names; what a delete does through them is CASCADE_PARITY's",
  REACH_PRIVILEGE_LOSSES: "the grants reach-privilege takes away, each on both engines; what a delete answers then is CASCADE_PARITY's",
  PRELOGIN_ENCRYPTION: "the ENCRYPTION values the PRELOGIN stand-in answers with (0081), [MS-TDS]'s and no engine's",
  TDS_PACKET: "the packet types the PRELOGIN stand-in tells apart in what a client sends (0081), [MS-TDS]'s and no engine's",
  PAGED_TENANT: 'the tenant the paged rows belong to (0085), which no shared case reads',
  PAGED_LATER:
    "how many customers lie past the paged lookup's first page (0085); what a search answers over them is lookups.integration.test.ts's, on both engines",
  DEFAULT_TABLE: "where the parity suites create the table DEFAULT_PARITY's cases are about",
  AUDITED_STAMPS: "what the stamps suites stamp parity.audited with (0153); what is stored is STAMP_PARITY's",
  AUDITED_PRICE_STAMPS: "what the stamps suites stamp parity.audited_price with (0153); what a change from a date stores is STAMP_PARITY's",
  AUDITED_POLICY: "who may do what with the stamps suites' audited form; what is stored is STAMP_PARITY's",
  AUDITED_PRICE_POLICY: "who may do what with the stamps suites' audited price form; what is stored is STAMP_PARITY's",
  ALICE: 'the person who creates in the stamps suites (0153)',
  BOB: 'the person who changes what Alice created in the stamps suites (0153)',
  LISTED_TABLE: "where the parity suites create the table CHECK_LIST_PARITY's cases are about",
  checkListOf: "data-core's reading of a check as the model and CHECK_LIST_PARITY compare it, a function",
  DECLINING_TABLE: "where the failures suites create the table DECLINE_PARITY's cases are about",
  DECLINING_REMOVABLE: "where the failures suites create the table DECLINE_PARITY's delete case is about",
  DECLINING_MESSAGES: "what DECLINING_TABLE's trigger raises for each note; what a write answers then is DECLINE_PARITY's",
  SAVED_ORDER_POLICY: "who may do what with the saves suites' order form; what a save stores is SAVE_PARITY's",
  SAVED_LINE_POLICY: "who may do what with the saves suites' line form; what a save stores is SAVE_PARITY's",
  SAVED_MARK_POLICY: "who may do what with the saves suites' mark form; what a save stores is SAVE_PARITY's",
  SAVED_ACCOUNT_POLICY: "who may do what with the saves suites' account form; what a save stores is SAVE_PARITY's",
  SAVED_ENTRY_POLICY: "who may do what with the saves suites' entry form; what a save stores is SAVE_PARITY's",
  SAVE_CLERK: 'the person who saves in the saves suites (0155)',
  SAVED_BOUNDS: "the bounds the saves suites' children are saved with; what a count holds is SAVE_PARITY's",
  SAVE_RACE_LOCK: "the application lock the saves suites' race holds, on each engine; what the race stores is SAVE_PARITY's",
  SAVE_DECLINED_REASON: "what the marks' trigger says to the person of a mark noted 'declined'; what a save answers then is SAVE_PARITY's",
  SAVE_SIZES: 'how many line changes the sized save suites measure (0155)',
  SIZED_ORDER_POLICY: "who may do what with the sized save suites' order form, which no shared case reads",
  SIZED_LINE_POLICY: "who may do what with the sized save suites' line form, which no shared case reads",
  ACTION_SCOPE: 'a discovery scope',
  ACTION_CLERK: 'the person who runs in the actions suites (0160)',
  ACTION_DECLINED_REASON: "what close_order says to the person of an order noted 'refuse'; what a run answers then is ACTION_PARITY's",
  PAGED_ORDERS: "the page of orders and one more the paged suites insert (0085); what the order line's select says over them is lookup-more.test.tsx's",
  STATES: 'what the PostgreSQL suites over the states schema expect (0170): SQL Server has no enum, so none is a shared case',
  STATES_MODEL: 'what discovery of the states schema must report (0170), held by the shared comparator on PostgreSQL alone, which has an enum',
  STATES_SCOPE: 'a discovery scope',
  BULK_PARITY:
    "what the server's e2e-bulk suite expects of a delete (0173) or a change (0175) of chosen records on both engines, held on the default images alone, as the server's suites run, so a family would be missing on every other image of the matrix",
}

/** What a call made while a file is collected gave: its options, or the sentence it threw. */
function attempt(call: () => unknown): unknown {
  try {
    return call()
  } catch (error) {
    return (error as Error).message
  }
}

// Called while this file is collected, as a test file calls covers().
const unknownCase = attempt(() => covers('postgres', 'filter: tenant_code = "nobody"'))
const noCase = attempt(() => covers('sqlserver'))
const noEngine = attempt(() => covers('oracle' as never, edgeCase('orderDate')))
let nested: unknown

describe('the shared cases', () => {
  // A new table of shared expectations exported here without a family would
  // be cases both adapters are held to that no report shows: this forces the
  // decision, a family or a reason it is not one.
  test('every runtime export is a function, a family of shared cases, or not a case for a reason', () => {
    const undecided = Object.entries(fixtures)
      .filter(([name, value]) => typeof value !== 'function' && FAMILIES[name] === undefined && NOT_CASES[name] === undefined)
      .map(([name]) => name)
    expect(undecided).toEqual([])
    // Each family is in the universe, and the comparators' tables are the ones exported.
    const universe = new Set(sharedCases())
    for (const [family, ids] of Object.entries(FAMILIES)) {
      expect(ids.length, family).toBeGreaterThan(0)
      expect(
        ids.filter((id) => !universe.has(id)),
        family,
      ).toEqual([])
      expect(Object.keys(fixtures), family).toContain(family)
    }
    expect([FIXTURE_MODEL, READER_ACCESS, WRITER_ACCESS, FIRST_SHIPMENT, SECOND_SHIPMENT]).not.toContain(undefined)
  })

  // Two filter entries with one column and value would be two cases with one
  // id, and the report could not say which of them a test asserted.
  test('has no id twice', () => {
    const ids = sharedCases()
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids.length).toBe(Object.values(FAMILIES).flat().length)
  })
})

/**
 * This file declares shared cases to test covers() itself, and holds none:
 * it starts no database. So each test that read a declaration takes it back
 * once read, and the report, which reads a test's meta, counts none of them
 * -- on main before 0067 it counted three cases as held by a unit test, and
 * 0067's rule that a declaration needs a server its leg recorded refused
 * them in CI (run 38945745676).
 */
function takeBack(task: { meta: { engine?: unknown; covers?: unknown } }): void {
  delete task.meta.engine
  delete task.meta.covers
}

describe('covers()', () => {
  // An id typed by hand that matches no case would be a declaration the
  // report counts for nothing, and an empty one a test that declares and
  // covers nothing: both fail the file while it is collected.
  test('refuses an id no shared case has, no case at all, and an engine that is not one', () => {
    expect(unknownCase).toMatch(/is not a shared case/)
    expect(noCase).toMatch(/name at least one shared case/)
    expect(noEngine).toMatch(/is not an engine/)
  })

  describe('declared on a suite', covers('postgres', edgeCase('orderDate'), shipmentCase('first')), () => {
    nested = attempt(() => covers('sqlserver', edgeCase('largestAmount')))

    // vitest merges meta shallowly: a test inside declaring covers() of its
    // own would replace the suite's cases rather than add to them, and the
    // suite's would silently stop counting.
    test('refuses a declaration inside it', ({ task }) => {
      expect(nested).toMatch(/already declares edge: orderDate, shipment: first/)
      takeBack(task)
    })

    // What the report reads is the test's meta, through the JSON reporter's
    // filter; a suite's declaration must reach the tests inside it.
    test('gives each test inside it the engine and the cases', ({ task }) => {
      expect(task.meta).toMatchObject({ engine: 'postgres', covers: [edgeCase('orderDate'), shipmentCase('first')] })
      takeBack(task)
    })
  })

  // A test's own declaration is its own meta.
  test('declared on a test, is that test’s meta', covers('sqlserver', refusalCase('deadlockVictim')), ({ task }) => {
    expect(task.meta).toMatchObject({ engine: 'sqlserver', covers: [refusalCase('deadlockVictim')] })
    takeBack(task)
  })
})
