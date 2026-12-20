import { render, screen, waitFor, within } from '@testing-library/react'
import { AgGridReact } from 'ag-grid-react'
import { useMemo, useRef, useState } from 'react'
import type { ReactElement } from 'react'
import { createDataClient, LIST_PAGE_SIZE } from '@formancy/data-client'
import type { DataClient, FormRecord, PublishedForm } from '@formancy/data-client'
import type { FormSchema } from '@formancy/spec'
import { useAfterRender } from './after-render.js'
import type { ArrangedColumn } from './columns.js'
import type { MasterOpen } from './detail.js'
import type { GridRow } from './grid-datasource.js'
import { columnDefsOf, gridOptionsFor } from './grid-options.js'
import type { Said } from './leave.js'
import type { RecordGridHandle } from './record-grid.js'
import { createSession } from './session.js'
import { useGridEdit } from './use-grid-edit.js'

/*
 * A Records grid whose open record has a lookup, without a server, for the
 * files that test a lookup's cell (0181) on what jsdom can show of it: AG
 * Grid as the page configures it, the page's own edit over a real session
 * and its real engine, a page of rows with more after it -- the infinite
 * row model's last row unknown, as a form holding more than a page lists
 * it -- and a client whose lookups a fake `fetch` answers from a list of
 * sixty customers, more than one lookup page, and whose every write the
 * network loses. Each search is recorded with its signal, and the test may
 * hold the searches or fail them. Its Branch is a lookup the form draws as
 * a list of its first page, which the cell does not edit and nothing asks
 * here.
 */

/** A client of no server: its lookups answered here, its every write lost by the network (0031). */
export interface Lookups {
  /** Every search sent, in order: its query, the answers it was told (0193), and the signal it was sent with. */
  searches: { query: string; answers: unknown; signal: AbortSignal | undefined }[]
  /** Every label request sent, by the tokens asked. */
  labels: string[][]
  /** Hold every search until `release`: a search out. */
  hold: boolean
  /** Refuse every search as an unreachable database is refused. */
  fail: boolean
  /** Let every held search go. */
  release(): void
}

/** Sixty customers: a lookup page of fifty and ten past it. */
export const CUSTOMERS = Array.from({ length: 60 }, (_, index) => ({ token: `c${String(index + 1)}`, label: `Customer ${String(index + 1)}` }))

/** The order's fields: a lookup the form searches, Customer, and one it draws as a list of its first page, Branch (0066). */
const FIELDS = [
  { key: 'id', type: 'number', label: 'Id' },
  { key: 'customer', type: 'select', label: 'Customer', optionsSource: 'customers', widget: 'typeahead' },
  { key: 'group', type: 'text', label: 'Group' },
  { key: 'branch', type: 'select', label: 'Branch', optionsSource: 'branches' },
] as const

export const DEFINITION = {
  form: {
    specVersion: '5',
    id: 'orders',
    title: 'Order',
    model: { fields: FIELDS },
    // Id is written by the database, as the generator draws it.
    logic: { rules: [{ target: 'id', kind: 'disabled', cel: 'true' }] },
    layouts: [{ name: 'default', nodes: FIELDS.map((field) => ({ kind: 'field', path: field.key })) }],
  } as unknown as FormSchema,
  operations: ['read', 'update'],
  readable: FIELDS.map((field) => field.key),
  list: null,
  deleting: null,
  copied: null,
  versions: null,
  writable: { create: null, update: ['customer', 'group', 'branch'] },
  moves: null,
  opens: [],
  together: null,
  actions: [],
  bulk: { delete: false, update: null, create: false },
} as unknown as PublishedForm

/** `DEFINITION`, its Customer's list told `reads` (formancy.ai 0252), in spec 7 as the server serves such a form (0193); itself where it reads nothing. */
function definitionOf(reads: readonly string[] | undefined): PublishedForm {
  if (reads === undefined) return DEFINITION
  const { form } = DEFINITION
  const fields = form.model.fields.map((field) => (field.key === 'customer' ? { ...field, optionsReads: [...reads] } : field))
  return { ...DEFINITION, form: { ...form, specVersion: '7', model: { ...form.model, fields } } }
}

const COLUMNS: ArrangedColumn[] = FIELDS.map((field) => ({
  key: field.key,
  label: field.label,
  sortable: false,
  source: 'optionsSource' in field ? field.optionsSource : null,
  shown: true,
}))

/** A page of orders, each of the customer of its number and of the first branch: the first, the open record, of Customer 1. */
export const RECORDS: FormRecord[] = Array.from({ length: LIST_PAGE_SIZE }, (_, index) => ({
  record: `k1:${String(index + 1)}`,
  version: '1',
  answers: { id: index + 1, customer: `c${String(index + 1)}`, group: 'Online', branch: 'b1' },
}))
const ROWS: GridRow[] = RECORDS.map((each, index) => ({
  id: each.record ?? '',
  record: each.record,
  version: each.version,
  answers: each.answers,
  labels: { customer: `Customer ${String(index + 1)}`, branch: 'Branch 1' },
}))

const words = (said: Said): string => said.map((part) => (typeof part === 'string' ? part : part.code)).join('')

function lookupsOf(): { lookups: Lookups; fetch: typeof fetch } {
  const held: Array<() => void> = []
  const lookups: Lookups = {
    searches: [],
    labels: [],
    hold: false,
    fail: false,
    release: () => {
      for (const go of held.splice(0)) go()
    },
  }
  const fetch: typeof globalThis.fetch = async (input, init) => {
    const path = new URL(input instanceof Request ? input.url : String(input), 'http://host.test').pathname
    const body = JSON.parse(typeof init?.body === 'string' ? init.body : '{}') as { search?: string; limit?: number; tokens?: string[]; answers?: unknown }
    const signal = init?.signal ?? undefined
    if (path.endsWith('/lookups/customers/query')) {
      lookups.searches.push({ query: body.search ?? '', answers: body.answers, signal })
      if (lookups.hold) await new Promise<void>((resolve) => held.push(resolve))
      signal?.throwIfAborted()
      if (lookups.fail) return Response.json({ code: 'unavailable', message: 'The database did not answer.' }, { status: 503 })
      const matched = CUSTOMERS.filter((each) => each.label.toLowerCase().includes((body.search ?? '').toLowerCase()))
      const limit = body.limit ?? LIST_PAGE_SIZE
      return Response.json({ rows: matched.slice(0, limit), hasMore: matched.length > limit, omitted: 0 })
    }
    if (path.endsWith('/lookups/customers/resolve')) {
      lookups.labels.push(body.tokens ?? [])
      return Response.json({ rows: CUSTOMERS.filter((each) => body.tokens?.includes(each.token) === true) })
    }
    throw new TypeError('Failed to fetch')
  }
  return { lookups, fetch }
}

/** What the page around the grid was told: each sentence on the grid's line, and how often it was asked to show the record's form, where F2 sends the keyboard to a field the form edits. */
export interface Told {
  line: string[]
  toRecord: number
}

function Grid({
  told,
  session,
  client,
  definition,
}: {
  told: Told
  session: ReturnType<typeof createSession>
  client: DataClient
  definition: PublishedForm
}): ReactElement {
  const openRef = useRef<MasterOpen>({ kind: 'record', token: 'k1:1' })
  const handle = useRef<RecordGridHandle | null>({ tell: (said: Said) => void told.line.push(words(said)) } as unknown as RecordGridHandle)
  const well = useRef<HTMLDivElement>(null)
  const after = useAfterRender()
  const edit = useGridEdit({
    client,
    formId: 'orders',
    definition,
    title: 'Order',
    columns: COLUMNS,
    renderer: 'react',
    drilling: false,
    sessions: [session],
    openRef,
    openToken: 'k1:1',
    holdsNew: false,
    grid: handle,
    after,
    open: () => {},
    toRecord: () => {
      told.toRecord += 1
    },
    offersNew: false,
    newRow: () => {},
  })
  const [options] = useState(() =>
    gridOptionsFor({
      labelledBy: 'records',
      firstColumn: () => 'id',
      on: {
        openToken: () => 'k1:1',
        ready: (api) => {
          // As record-grid.tsx: a popup is drawn in the well.
          api.setGridOption('popupParent', well.current)
          edit.attach(api)
          setTimeout(() => api.getRowNode('k1:1')?.setSelected(true), 0)
        },
        resized: () => {},
        asked: () => {},
        drilling: () => false,
        sorted: () => {},
        widthsSet: () => {},
        example: () => {},
        edits: (row, colId) => {
          const how = edit.how(row, colId)
          return how.kind === 'never' ? null : how.kind
        },
        edit: (row, colId, at) => edit.start(row, colId, at),
        moved: (at) => edit.moved(at),
      },
    }),
  )
  const columnDefs = useMemo(() => columnDefsOf(COLUMNS, undefined, new Set(), [], new Map(), undefined, edit), [edit])
  const [datasource] = useState(() => ({
    // No last row: more follow the page.
    getRows: (params: { successCallback: (rows: GridRow[], last?: number) => void }) => params.successCallback(ROWS, undefined),
  }))
  return (
    <main>
      <h3 id="records">Records</h3>
      <div ref={well} style={{ position: 'relative', width: 900, height: 300 }}>
        <AgGridReact<GridRow> gridOptions={options} columnDefs={columnDefs} datasource={datasource} />
      </div>
    </main>
  )
}

/** The grid, the first order open in a real session whose lookups `lookups` answers, its Customer's list told `reads` where any are given. */
export function mountLookupGrid(reads?: readonly string[]): { told: Told; session: ReturnType<typeof createSession>; lookups: Lookups } {
  document.title = 'Records'
  document.documentElement.lang = 'en'
  const told: Told = { line: [], toRecord: 0 }
  const { lookups, fetch } = lookupsOf()
  const client = createDataClient({ token: () => 'unused', fetch })
  const definition = definitionOf(reads)
  const session = createSession({ client, formId: 'orders', definition, renderer: 'react' })
  session.open(RECORDS[0])
  render(<Grid told={told} session={session} client={client} definition={definition} />)
  return { told, session, lookups }
}

/** The marks a row's first cell says after its Id (0179). */
const MARKS = /(Saving…|Not saved|May have been saved)$/

export const lookupGrid = (): HTMLElement => screen.getByRole('grid', { name: 'Records' })

/** The cell of `colId` in the row whose Id is `id`, whatever its mark: by the `col-id` AG Grid writes on it and the Id cell's text, since the tree names a cell by its value alone. */
export async function lookupCell(id: string, colId: string): Promise<HTMLElement> {
  return waitFor(() => {
    const row = within(lookupGrid())
      .getAllByRole('row')
      .find((each) =>
        within(each)
          .queryAllByRole('gridcell')
          .some((cell) => cell.getAttribute('col-id') === 'id' && (cell.textContent ?? '').replace(MARKS, '') === id),
      )
    const cell =
      row === undefined
        ? undefined
        : within(row)
            .queryAllByRole('gridcell')
            .find((each) => each.getAttribute('col-id') === colId)
    if (cell === undefined) throw new Error(`no cell ${colId} in row ${id}`)
    return cell
  })
}
