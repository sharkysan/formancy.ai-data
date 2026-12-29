import type { DataClient, FormMenu, FormRecord, PublishedForm, SaveBody, UnknownWrite, WriteOutcome } from '@formancy/data-client'
import { tSentence } from './say.js'

/*
 * Records from memory behind the client's own calls, for the suites that ask
 * what the page does with an answer and not what a database answers: orders,
 * and the lines of one, each at a version, an update refused stale as the server refuses it, and
 * every update kept as it was sent. An answer can be held, or lost before or
 * after its update was stored. No driver is faked: what the engines store and
 * refuse is take-back-page.test.tsx's, on both.
 */

type Answers = Record<string, unknown>
export interface Sent {
  form: string
  record: string
  version: string
  answers: Answers
  rows?: SaveBody['rows']
}

export const STALE = 'The record changed since it was read. Reload it, review the changes, and save again.'

const FIELDS = ['amount', 'status', 'notes']

/** An order as the server serves it: its amount required, its status held to moves, placed going back to draft and shipped nowhere, and a stamp nobody writes. */
export function orderForm(over: Partial<PublishedForm> = {}): PublishedForm {
  return {
    form: {
      specVersion: '5',
      id: 'order',
      title: 'Order',
      model: {
        fields: [
          { key: 'amount', type: 'text', label: 'Amount', required: true },
          { key: 'status', type: 'select', label: 'Status', options: ['draft', 'placed', 'shipped'].map((value) => ({ value, label: value })) },
          { key: 'notes', type: 'text', label: 'Notes' },
          { key: 'changed', type: 'text', label: 'Changed' },
        ],
      },
    },
    operations: ['read', 'create', 'update'],
    readable: [...FIELDS, 'changed'],
    list: { searchable: ['notes'], sortable: ['amount', 'notes'], filterable: [], views: [], own: [] },
    deleting: null,
    copied: null,
    versions: null,
    writable: { create: FIELDS, update: FIELDS },
    moves: {
      field: 'status',
      moves: [
        { from: null, to: 'draft' },
        { from: 'draft', to: 'placed' },
        { from: 'placed', to: 'draft' },
        { from: 'placed', to: 'shipped' },
      ],
      labels: [],
    },
    opens: [],
    together: null,
    actions: [],
    bulk: { delete: false, update: null, create: false },
    ...over,
  } as unknown as PublishedForm
}

/** An order's line: a child of it, listed under it and saved alone. */
const LINE: PublishedForm = {
  ...orderForm(),
  form: {
    specVersion: '5',
    id: 'line',
    title: 'Order line',
    model: {
      fields: [
        { key: 'order', type: 'text', label: 'Order' },
        { key: 'quantity', type: 'text', label: 'Quantity' },
      ],
    },
  },
  operations: ['read', 'update'],
  readable: ['order', 'quantity'],
  list: { searchable: [], sortable: [], filterable: [], views: [], own: [] },
  writable: { create: null, update: ['order', 'quantity'] },
  moves: null,
} as unknown as PublishedForm

/** A person's menu: the orders, with their lines under each, and one more form to go to. */
export const MENU = {
  forms: [
    {
      id: 'order',
      title: 'Order',
      group: null,
      operations: ['read', 'create', 'update'],
      children: [{ form: 'line', field: 'order', one: false, when: null }],
    },
    { id: 'other', title: 'Other order', group: null, operations: ['read', 'create', 'update'], children: [] },
    { id: 'line', title: 'Order line', group: null, operations: ['read', 'update'], children: [] },
  ],
} as unknown as FormMenu

export interface Memory {
  client: DataClient
  /** Each update asked for, in order, as sent. */
  sent: Sent[]
  /** How often the records were listed, by form. */
  listed: string[]
  /** The record as stored. */
  stored(record: string): FormRecord
  /** Somebody else's update of it. */
  change(record: string, answers: Answers): void
  /** The next write's answer held until `answer`. */
  hold(): void
  answer(): void
  /** The next write answered so, and not stored. */
  refuse(refusal: { status: number; code: string; message: string; fieldErrors?: Array<{ field: string; code: string; message: string }> }): void
  /** The next write's answer lost, its update stored or not. */
  lose(stored: boolean): void
}

const tokenOf = (id: number): string => `k1:${String(id)}`

export function memory({ count = 3, definition = orderForm() }: { count?: number; definition?: PublishedForm } = {}): Memory {
  const records = new Map<string, FormRecord>()
  for (let id = 1; id <= count; id += 1) {
    records.set(tokenOf(id), {
      record: tokenOf(id),
      version: '1',
      answers: { amount: `${String(id)}.00`, status: 'draft', notes: `note ${String(id)}`, changed: 'at 1' },
    })
  }
  // The first order's lines, their quantities 1 and 2.
  for (const id of [1, 2]) records.set(`k1:1,${String(id)}`, { record: `k1:1,${String(id)}`, version: '1', answers: { order: 'k1:1', quantity: String(id) } })
  const sent: Sent[] = []
  const listed: string[] = []
  const waiting: Array<() => void> = []
  let holding = false
  let next: ((write: () => WriteOutcome, request: Sent) => WriteOutcome) | null = null

  const stored = (record: string): FormRecord => {
    const found = records.get(record)
    if (found === undefined) throw new Error(`no record ${record}`)
    return structuredClone(found)
  }
  const store = (record: string, answers: Answers): FormRecord => {
    const { version, answers: held } = stored(record)
    const now = String(Number(version) + 1)
    const stamp = 'quantity' in held ? {} : { changed: `at ${now}` }
    records.set(record, { record, version: now, answers: { ...held, ...(answers as FormRecord['answers']), ...stamp } })
    return stored(record)
  }
  /** Out until `answer`, where the case held the next write. */
  const answered = async (): Promise<void> => {
    if (!holding) return
    holding = false
    await new Promise<void>((resolve) => waiting.push(resolve))
  }
  const write = async (request: Sent): Promise<WriteOutcome> => {
    sent.push(structuredClone(request))
    const say = next
    next = null
    const update = (): WriteOutcome =>
      stored(request.record).version === request.version
        ? { ok: true, value: store(request.record, request.answers) }
        : // In the page's language, as the client the page makes hands every refusal on (0243).
          { ok: false, status: 409, code: 'stale', message: tSentence({ message: STALE }) }
    await answered()
    return say === null ? update() : say(update, request)
  }

  const client = {
    form: async (id: string) => ({
      ok: true,
      value: id === 'order' ? definition : id === 'line' ? LINE : { ...definition, form: { ...definition.form, id, title: 'Other order' } },
    }),
    list: async (form: string, query: { after?: string | null; limit?: number; parent?: { record: string } | null } = {}) => {
      listed.push(form)
      const lines = form === 'line'
      const all = [...records.values()].filter(
        ({ answers }) => 'quantity' in answers === lines && (!lines || (query.parent?.record ?? null) === answers['order']),
      )
      const from = query.after === undefined || query.after === null ? 0 : Number(query.after)
      const limit = query.limit ?? 50
      const rows = all.slice(from, from + limit)
      const hasMore = from + limit < all.length
      return { ok: true, value: { rows: structuredClone(rows), hasMore, next: hasMore ? String(from + limit) : null } }
    },
    read: async (_form: string, record: string) => ({ ok: true, value: stored(record) }),
    resolve: async () => ({ ok: true, value: [] }),
    query: async () => ({ ok: true, value: { rows: [], hasMore: false, omitted: 0 } }),
    update: async (form: string, { record, version, answers }: Sent) => write({ form, record, version, answers }),
    create: async (_form: string, answers: Answers) => {
      await answered()
      const id = tokenOf(records.size - 1)
      records.set(id, {
        record: id,
        version: '1',
        answers: { amount: null, status: null, notes: null, changed: 'at 1', ...(answers as FormRecord['answers']) },
      })
      return { ok: true, value: stored(id) }
    },
    delete: async (_form: string, { record }: { record: string }) => {
      records.delete(record)
      return { ok: true, value: { record, deleted: true } }
    },
    reconcile: async (_form: string, unknown: UnknownWrite) => {
      const current = stored(unknown.record ?? '')
      return { ok: true, state: current.version === unknown.version ? 'unchanged' : 'changed', current }
    },
  } as unknown as DataClient

  return {
    client,
    sent,
    listed,
    stored,
    change: (record, answers) => void store(record, answers),
    hold: () => {
      holding = true
    },
    answer: () => waiting.shift()?.(),
    refuse: (refusal) => {
      next = () => ({ ok: false, ...refusal })
    },
    lose: (stores) => {
      next = (update, { record, version }) => {
        if (stores) update()
        return { ok: false, status: 0, code: 'unknown-outcome', message: 'Lost.', operation: 'update', record, version, origin: 'transport' }
      }
    },
  }
}
