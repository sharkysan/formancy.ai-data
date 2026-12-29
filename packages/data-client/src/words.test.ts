import { sentence } from '@formancy/data-core'
import type { LinesBody, SavePart, Sentence } from '@formancy/data-core'
import { describe, expect, test } from 'vitest'
import { createDataClient } from './client.js'
import type { DataClient } from './client.js'
import type { UnknownLines } from './lines.js'
import type { UnknownChosen } from './chosen.js'
import type { Say } from './words.js'
import type { UnknownWrite } from './writes.js'

/*
 * The one place a refusal's sentences become the page's (0243): every
 * function of the client, through a `fetch` that answers as the server
 * would, with a `say` that marks what it was given. A sentence that came
 * round it is one a German reads in English, whichever screen shows it.
 */

const RECORD = { record: 'k1:7', version: '00000000000007d1' }
const PAGE: LinesBody = { headers: ['Amount', 'Colour'], lines: [{ line: 2, cells: ['1.5', 'red'] }] }
const PART: SavePart = { form: 'line', field: 'order' }

/** A sentence in the page's language, as a suite can tell it: by its text and what stands in its gaps. */
const spoken = ({ message, said }: Sentence): string =>
  said === undefined
    ? `⟦${message}⟧`
    : `⟦${said.text} ${Object.entries(said.values)
        .map((entry) => entry.join('='))
        .join(' ')}⟧`

const NOT_A_FIELD = sentence('{field} is not a field of this form', { field: 'discount' })
const TOO_LONG = sentence('At most {n} characters.', { n: 20 })

/** The refusal every function meets below: a sentence with a gap, on the request and on a field. */
const REFUSED = { code: 'over-posting', ...NOT_A_FIELD, fieldErrors: [{ field: 'notes', code: 'too-long', ...TOO_LONG }] }
const REFUSED_SPOKEN = {
  code: 'over-posting',
  message: '⟦{field} is not a field of this form field=discount⟧',
  fieldErrors: [{ field: 'notes', code: 'too-long', message: '⟦At most {n} characters. n=20⟧' }],
}

const answering =
  (status: number, body: unknown): typeof fetch =>
  () =>
    Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }))

const clientOf = (fetch: typeof globalThis.fetch, say: Say = spoken): DataClient => createDataClient({ token: () => 't', fetch, say })

const LOST: UnknownWrite = { ok: false, status: 0, code: 'unknown-outcome', message: '', operation: 'update', ...RECORD, origin: 'transport' }
const LOST_CHOSEN: UnknownChosen = {
  ok: false,
  status: 0,
  code: 'unknown-outcome',
  message: '',
  operation: 'delete-chosen',
  records: [RECORD],
  origin: 'transport',
}
const LOST_LINES: UnknownLines = {
  ok: false,
  status: 0,
  code: 'unknown-outcome',
  message: '',
  operation: 'create-lines',
  page: PAGE,
  writeId: '0123456789abcdef0123456789abcdef',
  origin: 'transport',
}

/** Every function of the client once: one added without a case here does not compile. */
const calls = (client: DataClient): Record<keyof DataClient, () => Promise<unknown>> => ({
  forms: () => client.forms(),
  form: () => client.form('order'),
  read: () => client.read('order', 'k1:7'),
  list: () => client.list('order'),
  count: () => client.count('order'),
  exportRecords: () => client.exportRecords('order'),
  create: () => client.create('order', {}),
  update: () => client.update('order', { ...RECORD, answers: {} }),
  supersede: () => client.supersede('order', { ...RECORD, answers: {} }),
  delete: () => client.delete('order', RECORD),
  deleteChosen: () => client.deleteChosen('order', { records: [RECORD] }),
  updateChosen: () => client.updateChosen('order', { records: [RECORD], answers: {} }),
  save: () => client.save('order', { record: { create: { answers: {} } }, rows: [] }),
  runAction: () => client.runAction('order', 'close', { records: [RECORD], answers: {} }),
  saveView: () => client.saveView('order', { name: 'Mine', filter: [], sort: [] }),
  removeView: () => client.removeView('order', 'Mine'),
  reconcile: () => client.reconcile('order', LOST),
  reconcileChosen: () => client.reconcileChosen('order', LOST_CHOSEN),
  checkLines: () => client.checkLines('order', PAGE),
  createLines: () => client.createLines('order', PAGE),
  linesAnswer: () => client.linesAnswer('order', LOST_LINES),
  reconcileLines: () => client.reconcileLines('order', LOST_LINES, [{ line: 2, status: 200, record: 'k1:7' }]),
  query: () => client.query('order', 'customer', { operation: 'read', search: '' }),
  resolve: () => client.resolve('order', 'customer', { operation: 'read', tokens: ['k1:1'] }),
})

/** Every `message` anywhere in `value`, and whether anything in it still carries what a sentence is made of. */
function sentencesIn(value: unknown): { messages: string[]; said: boolean } {
  const messages: string[] = []
  let said = false
  const visit = (at: unknown): void => {
    if (typeof at !== 'object' || at === null) return
    for (const [key, each] of Object.entries(at)) {
      if (key === 'message') messages.push(String(each))
      if (key === 'said' || key === 'problemsSaid') said = true
      visit(each)
    }
  }
  visit(value)
  return { messages, said }
}

describe('the page’s words for a refusal', () => {
  // One function left out is one screen in English, which no component's test would see: each shows the message it is given.
  test('every function of the client hands on what the server refused in them, field errors included', async () => {
    for (const [name, call] of Object.entries(calls(clientOf(answering(422, REFUSED))))) {
      const { messages, said } = sentencesIn(await call())
      expect(messages, name).toEqual([REFUSED_SPOKEN.message, REFUSED_SPOKEN.fieldErrors[0]?.message])
      expect(said, name).toBe(false)
    }
  })

  // The client's own sentences are said where the server says none: a lost answer above all, which asks something of the person.
  test('and its own, where nothing answers and where what answers is not the server', async () => {
    const silent: typeof fetch = () => Promise.reject(new TypeError('Failed to fetch'))
    for (const fetch of [silent, answering(200, { hello: 'portal' }), answering(500, 'down')]) {
      for (const [name, call] of Object.entries(calls(clientOf(fetch)))) {
        const { messages } = sentencesIn(await call())
        expect(messages, name).toHaveLength(1)
        expect(messages[0], name).toMatch(/^⟦[A-Z].*\.⟧$/)
      }
    }
  })

  test('and the refusal of a name that is none, with nothing sent', async () => {
    const sent: unknown[] = []
    const client = clientOf(((url: unknown) => sent.push(url)) as unknown as typeof fetch)
    for (const outcome of [
      await client.form('..'),
      await client.create('..', {}),
      await client.createLines('..', PAGE),
      await client.deleteChosen('..', { records: [RECORD] }),
    ])
      expect(outcome).toMatchObject({ code: 'invalid-name', message: expect.stringMatching(/^⟦/) as string })
    expect(sent).toEqual([])
  })

  // Each of several records is refused inside a 200, where nothing says that there is a refusal at all.
  test('each chosen record’s, and one not sent', async () => {
    const answer = { records: [{ sent: true, status: 422, body: REFUSED }, { sent: false }] }
    const two = { records: [RECORD, { ...RECORD, record: 'k1:8' }] }
    const client = clientOf(answering(200, answer))
    for (const [outcome, unsent] of [
      [await client.deleteChosen('order', two), 'This record was not sent, so it was not deleted: the request stopped before it.'],
      [await client.updateChosen('order', { ...two, answers: {} }), 'This record was not sent, so it was not changed: the request stopped before it.'],
    ] as const)
      expect(outcome).toEqual({
        ok: true,
        value: [
          { ok: false, status: 422, ...REFUSED_SPOKEN },
          { ok: false, status: 0, code: 'not-sent', message: `⟦${unsent}⟧`, ...RECORD, record: 'k1:8' },
        ],
      })
  })

  test('each line’s of a file, why a column is not written, and the answer the server kept', async () => {
    const lines = { ...PAGE, lines: [...PAGE.lines, { line: 3, cells: ['2', 'blue'] }] }
    const created = {
      lines: [
        { line: 2, sent: true, status: 422, body: REFUSED },
        { line: 3, sent: false },
      ],
    }
    const outcomes = [
      { line: 2, outcome: { ok: false, status: 422, ...REFUSED_SPOKEN } },
      {
        line: 3,
        outcome: {
          ok: false,
          status: 0,
          code: 'not-sent',
          message: '⟦This line was not sent, so no record was created from it: the request stopped before it.⟧',
        },
      },
    ]
    expect(await clientOf(answering(200, created)).createLines('order', lines)).toEqual({ ok: true, value: outcomes })
    const kept = clientOf(answering(200, { status: 200, body: created }))
    expect(await kept.linesAnswer('order', { ...LOST_LINES, page: lines })).toEqual({ ok: true, value: { ok: true, value: outcomes } })
    expect(await kept.reconcileLines('order', { ...LOST_LINES, page: lines })).toEqual(
      outcomes.map(({ line, outcome }) => ({ line, reconciliation: { ok: true, state: 'kept', outcome } })),
    )
    const target = { field: 'amount', holds: 'value' }
    const keyed = sentence('The “{column}” column is the one this lookup is read from: a label is for recognising a row.', { column: 'Customer (key)' })
    const checked = {
      columns: [
        { header: 'Amount', target, written: true },
        { header: 'Colour', target: null, written: false, reason: 'label', ...keyed },
      ],
      lines: [
        { line: 2, status: 422, body: REFUSED },
        { line: 3, status: 200, record: null },
      ],
    }
    expect(await clientOf(answering(200, checked)).checkLines('order', lines)).toEqual({
      ok: true,
      value: {
        columns: [
          { header: 'Amount', target, written: true },
          { header: 'Colour', target: null, written: false, reason: 'label', message: spoken(keyed) },
        ],
        lines: [
          { line: 2, status: 422, body: REFUSED_SPOKEN },
          { line: 3, status: 200, record: null },
        ],
      },
    })
  })

  // A file's columns are refused in a list of sentences, and a save's parts each with their own: neither is the refusal's message.
  test('every problem of a file’s columns, and every part’s of a save', async () => {
    const problems = [sentence('The map gives {given} columns where the file has {columns}.', { given: 1, columns: 2 }), { message: 'Another.' }]
    const columns = {
      code: 'file-columns',
      message: 'The file’s columns cannot be given to this form’s fields.',
      problems: problems.map((problem) => problem.message),
      problemsSaid: [problems[0]?.said, null],
    }
    expect(await clientOf(answering(422, columns)).checkLines('order', PAGE)).toEqual({
      ok: false,
      status: 422,
      code: 'file-columns',
      message: '⟦The file’s columns cannot be given to this form’s fields.⟧',
      problems: problems.map(spoken),
    })
    const parts = { code: 'invalid-values', message: 'A selection is not one of the options.', parts: [{ at: PART, fieldErrors: REFUSED.fieldErrors }] }
    expect(await clientOf(answering(422, parts)).save('order', { record: { create: { answers: {} } }, rows: [] })).toEqual({
      ok: false,
      status: 422,
      code: 'invalid-values',
      message: '⟦A selection is not one of the options.⟧',
      parts: [{ at: PART, fieldErrors: REFUSED_SPOKEN.fieldErrors }],
    })
  })

  // A trigger's own reason may be spelled as one of the server's sentences: said in the page's words, a deployment's rule would be somebody else's.
  test('never a reason of the deployment’s own, on the record or on a field', async () => {
    const reason = 'No such record.'
    const declined = { code: 'declined', message: reason, fieldErrors: [{ field: 'notes', code: 'declined', message: reason }] }
    const asked: Sentence[] = []
    const client = clientOf(answering(422, declined), (said) => {
      asked.push(said)
      return 'translated'
    })
    expect(await client.create('order', {})).toEqual({ ok: false, status: 422, ...declined })
    expect(asked).toEqual([])
  })

  // A proxy, or a server of a later release, may send anything under the name: a gap it does not fill would be drawn as "undefined".
  test('a sentence whose making is no such thing is said by its English', async () => {
    for (const said of ['text', { text: 'a' }, { text: 'a', values: { n: 1 } }, { values: {} }, null])
      expect(await clientOf(answering(422, { code: 'x', message: 'As it was sent.', said })).read('order', 'k1:7')).toMatchObject({
        message: '⟦As it was sent.⟧',
      })
  })

  // A host page of one language gives no function, and reads what it always read.
  test('where the page gives none, each is its English and nothing beside it', async () => {
    const outcome = await createDataClient({ token: () => 't', fetch: answering(422, REFUSED) }).create('order', {})
    expect(outcome).toEqual({
      ok: false,
      status: 422,
      code: 'over-posting',
      message: 'discount is not a field of this form',
      fieldErrors: [{ field: 'notes', code: 'too-long', message: 'At most 20 characters.' }],
    })
  })
})
