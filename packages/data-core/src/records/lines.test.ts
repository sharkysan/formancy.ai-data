import type { FormSchema } from '@formancy/spec'
import { describe, expect, test } from 'vitest'
import type { ApiValue } from '../codecs/codec.js'
import { generateForm } from '../generate/generate.js'
import type { FormBindings } from '../generate/types.js'
import type { MetadataSnapshot, NormalizedType, ObjectMeta } from '../metadata.js'
import type { FormPolicy } from '../policy/types.js'
import { csvHeader, csvRecord } from './csv.js'
import type { CsvCell } from './csv.js'
import { readCsv } from './csv-read.js'
import { exportColumns, exportText } from './export.js'
import { formInEach } from '../presentation/in-language.js'
import { EMPTY_PRESENTATION } from '../presentation/types.js'
import { headedIn, lineAnswers, linesColumns, linesMap } from './lines.js'
import type { LinesColumn, LinesMap } from './lines.js'
import { planCreate } from './plan.js'
import { auditedForm, audited, AUDITED_POLICY, signedIn } from './test-stamps.js'
import {
  AUDITOR,
  CLERK,
  col,
  DATE,
  described,
  INT32,
  INT64,
  INTAKE,
  ORDER_POLICY,
  orderForm,
  PG,
  restrict,
  sales,
  snapshot,
  table,
  TENANT,
  text,
} from './test-support.js'
import { english } from '../test-english.js'

/*
 * A file's columns given to a form's fields, and its lines read into the
 * answers a create takes (0182). The default map is the export's own
 * header row (0079); a caller's map gives each column a field or leaves
 * it out. Every column not written is said, with why; a line's cells go
 * through the create's own codecs, as the export's cells came out of them.
 */

const ORDER = orderForm(PG)

/** Each column's header and fate, the shape a test compares. */
function fates(columns: readonly LinesColumn[]): Array<[string, string]> {
  return columns.map((column) => [column.header, column.written ? `${column.target.field} ${column.target.holds}` : column.reason])
}

/** The columns, or the test fails with the refusal's words. */
function columnsOf(...args: Parameters<typeof linesColumns>): LinesColumn[] {
  const read = linesColumns(...args)
  if (!read.ok) throw new Error(`expected the columns, got ${read.code}: ${read.message} ${'problems' in read ? read.problems.join(' | ') : ''}`)
  return read.columns
}

/** The order form with `notes` headed "Group", as an administrator may label two fields alike. */
const REPEATED: FormSchema = {
  ...ORDER.form,
  model: { fields: ORDER.form.model.fields.map((field) => (field.key === 'notes' ? { ...field, label: 'Group' } : field)) },
}

/** The clerk's export of the order form: its headers, as exportColumns heads them. */
function exportHeaders(form: FormSchema = ORDER.form, bindings: FormBindings = ORDER.bindings, readable: readonly string[] = CLERK_READS): string[] {
  return exportColumns(form, bindings, readable).headers
}
const CLERK_READS = ['id', 'customer', 'order_date', 'status', 'amount', 'notes', 'group', 'employee', 'approved_by', 'paid']

/** The order form as published, then in German, two of its fields named there and one lookup. */
const EACH = formInEach({
  form: ORDER.form,
  base: ORDER.form,
  bindings: ORDER.bindings,
  snapshot: PG,
  presentation: {
    ...EMPTY_PRESENTATION,
    translations: [
      {
        language: 'de',
        fields: [
          { field: 'customer', label: 'Kunde' },
          { field: 'order_date', label: 'Datum' },
          { field: 'notes', label: 'Bemerkungen' },
        ],
      },
    ],
  },
})
const [PUBLISHED, GERMAN] = EACH as [FormSchema, FormSchema]

describe('the language a file is headed in', () => {
  // Download CSV heads a file in its person's language (0242), and Import
  // CSV reads one back: read by the published words alone, every German
  // column of it was Not written. Watched failing so.
  test('is the file’s own: an export in each language reads back column by column', () => {
    for (const form of EACH) {
      const headers = exportHeaders(form)
      expect(headedIn(EACH, ORDER.bindings, headers)).toBe(form)
      expect(fates(columnsOf(PG, headedIn(EACH, ORDER.bindings, headers), ORDER.bindings, ORDER_POLICY, CLERK, headers)).map(([, fate]) => fate)).toEqual(
        fates(columnsOf(PG, ORDER.form, ORDER.bindings, ORDER_POLICY, CLERK, exportHeaders())).map(([, fate]) => fate),
      )
    }
  })

  // A person takes columns out and moves them, and the words left still
  // say which language they are; where they do not, or are keys, the file
  // is read as it always was.
  test('is told by the columns left, and is the published one where nothing tells', () => {
    expect(headedIn(EACH, ORDER.bindings, ['Bemerkungen', 'Amount', 'Kunde (key)'])).toBe(GERMAN)
    expect(headedIn(EACH, ORDER.bindings, ['Notes', 'Amount', 'Kunde'])).toBe(PUBLISHED)
    for (const headers of [['Amount', 'Status'], ['notes', 'amount'], ['x'], []])
      expect(headedIn(EACH, ORDER.bindings, headers), headers.join()).toBe(PUBLISHED)
  })
})

describe('the default map', () => {
  // 0079 let two fields share a label, and by name two columns headed
  // "Group" cannot be told apart; the export's own row, in its own order,
  // is matched column by column, so its file reads back. Watched failing
  // matched by name: "“Group” is the heading of two fields".
  test('matches the export’s own header row by position, though two labels repeat', () => {
    const headers = exportHeaders(REPEATED)
    expect(headers.filter((header) => header === 'Group')).toHaveLength(2)
    const columns = columnsOf(PG, REPEATED, ORDER.bindings, ORDER_POLICY, CLERK, headers)
    expect(fates(columns)).toEqual([
      ['Id', 'never-written'],
      ['Customer', 'label'],
      ['Customer (key)', 'customer key'],
      ['Order date', 'order_date value'],
      ['Status', 'status value'],
      ['Amount', 'amount value'],
      ['Group', 'notes value'],
      ['Group', 'group value'],
      ['Employee', 'label'],
      ['Employee (key)', 'employee key'],
      ['Approved by', 'approved_by value'],
      ['Paid', 'paid value'],
    ])
  })

  // Reordered, the file is not the export's, and a repeated label is a
  // header two fields answer: refused once, naming the header and both
  // fields' keys, so the person can head each column by its key.
  test('refuses a header two fields answer, naming it and both fields’ keys', () => {
    const headers = exportHeaders(REPEATED).reverse()
    expect(english(linesColumns(PG, REPEATED, ORDER.bindings, ORDER_POLICY, CLERK, headers))).toEqual({
      ok: false,
      code: 'file-columns',
      message: 'The file’s columns cannot be given to this form’s fields.',
      problems: ['“Group” is the heading of two fields, group and notes: head its column by the key of the one it fills.'],
    })
  })

  // A file headed by keys -- a program's, or one a person typed -- reads
  // too, a lookup's token under `<key> (key)`; and a heading outranks a
  // key, so a field labelled with another's key is the one that label
  // names. Watched failing with keys ranked with headings: “notes” the
  // heading of two fields.
  test('reads a header that is a field’s key, and a heading before a key', () => {
    const columns = columnsOf(PG, ORDER.form, ORDER.bindings, ORDER_POLICY, CLERK, ['customer (key)', 'order_date', 'amount', 'paid'])
    expect(fates(columns)).toEqual([
      ['customer (key)', 'customer key'],
      ['order_date', 'order_date value'],
      ['amount', 'amount value'],
      ['paid', 'paid value'],
    ])
    const relabelled: FormSchema = {
      ...ORDER.form,
      model: { fields: ORDER.form.model.fields.map((field) => (field.key === 'group' ? { ...field, label: 'notes' } : field)) },
    }
    expect(fates(columnsOf(PG, relabelled, ORDER.bindings, ORDER_POLICY, CLERK, ['Customer (key)', 'Order date', 'Amount', 'notes']))).toEqual([
      ['Customer (key)', 'customer key'],
      ['Order date', 'order_date value'],
      ['Amount', 'amount value'],
      ['notes', 'group value'],
    ])
  })

  // The map a page offers to change is the reading's own: linesMap is what
  // linesColumns reads with when given none, so the two cannot disagree.
  test('is what linesColumns reads with when the caller gives no map', () => {
    const headers = exportHeaders(REPEATED)
    const map = linesMap(REPEATED, ORDER.bindings, ORDER_POLICY, CLERK, headers)
    if (!map.ok) throw new Error(map.message)
    expect(columnsOf(PG, REPEATED, ORDER.bindings, ORDER_POLICY, CLERK, headers, map.map)).toEqual(
      columnsOf(PG, REPEATED, ORDER.bindings, ORDER_POLICY, CLERK, headers),
    )
  })
})

describe('a column that is not written', () => {
  // A file the export made holds every field the person may read, and a
  // single create refuses a non-empty value in a field it does not write
  // as tampering (0022); refusing each line for its old Id would make no
  // exported file readable back, so such a column is not written, and said,
  // never dropped in silence. Watched failing with the reasons ranked as
  // the over-posting check ranks them: the pinned tenant said
  // never-written.
  test('is said with its reason: the database’s, the context’s, the server’s, the policy’s, or none heads it', () => {
    const source = audited('postgres')
    const form = auditedForm(source)
    const headers = [
      ...exportColumns(
        form.form,
        form.bindings,
        form.bindings.fields.map((binding) => binding.field),
      ).headers,
      'Colour',
    ]
    const read = linesColumns(source, form.form, form.bindings, AUDITED_POLICY, signedIn('alice'), headers)
    if (!read.ok) throw new Error(read.message)
    expect(read.columns.map((column) => [column.header, column.written ? 'written' : `${column.reason}: ${column.message}`])).toEqual([
      ['Id', 'never-written: The database writes this column (identity-always).'],
      ['Tenant id', 'pinned: Its value comes from the trusted context, never from a file.'],
      ['Note', 'written'],
      ['Created by', 'stamped: The server stamps it: who wrote a record, and when, never comes from a file.'],
      ['Created at', 'stamped: The server stamps it: who wrote a record, and when, never comes from a file.'],
      ['Created in', 'stamped: The server stamps it: who wrote a record, and when, never comes from a file.'],
      ['Changed by', 'stamped: The server stamps it: who wrote a record, and when, never comes from a file.'],
      ['Changed at', 'stamped: The server stamps it: who wrote a record, and when, never comes from a file.'],
      ['Changed on', 'stamped: The server stamps it: who wrote a record, and when, never comes from a file.'],
      ['Noted at', 'not-writable: You may not write it.'],
      ['Colour', 'unmatched: No field of this form is headed so.'],
    ])
  })

  // A lookup's key column wins: a label is for recognising a row, neither
  // exact nor unique (display.ts), so beside its key the label is said as
  // what it is. Without a key column, the label column fills the lookup
  // (0184, lines-labels.test.ts).
  test('is a lookup’s label beside its key column, and not one without it', () => {
    const columns = columnsOf(PG, ORDER.form, ORDER.bindings, ORDER_POLICY, CLERK, ['Customer', 'Customer (key)', 'Order date', 'Amount', 'Employee'])
    expect(columns.map((column) => (column.written ? column.header : `${column.header}: ${column.message}`))).toEqual([
      'Customer: The “Customer (key)” column is the one this lookup is read from: a label is for recognising a row.',
      'Customer (key)',
      'Order date',
      'Amount',
      'Employee',
    ])
  })

  // A field the account may not INSERT is never written (0027), whatever
  // the policy grants; the reason is the database's, not the person's.
  test('is one the connection’s account may not insert', () => {
    const source = snapshot('postgres', (objects) => restrict(objects, 'order', 'group', { insert: false }))
    const form = orderForm(source)
    const columns = columnsOf(source, form.form, form.bindings, ORDER_POLICY, CLERK, ['Customer (key)', 'Order date', 'Amount', 'Group'])
    expect(columns[3]).toMatchObject({ header: 'Group', written: false, reason: 'never-written', message: 'This connection’s account may not insert it.' })
  })

  // A field the person may read and the policy lets them not write is
  // theirs to see in the file and not to write from it.
  test('is one the person may read and not write', () => {
    const policy: FormPolicy = { ...ORDER_POLICY, fields: { ...ORDER_POLICY.fields, status: { read: ['clerk'], write: [] } } }
    const columns = columnsOf(PG, ORDER.form, ORDER.bindings, policy, CLERK, ['Customer (key)', 'Order date', 'Amount', 'Status'])
    expect(columns[3]).toMatchObject({ header: 'Status', written: false, reason: 'not-writable', message: 'You may not write it.' })
  })

  // A field the person may neither read nor write is not theirs to know
  // of: its header reads as one no field answers, as for a stranger's,
  // never "you may not write it", which would say it exists. The intake
  // role creates and reads nothing.
  test('is one no field the person knows of heads, though the form has it', () => {
    const columns = columnsOf(PG, ORDER.form, ORDER.bindings, ORDER_POLICY, INTAKE, ['Customer (key)', 'Order date', 'Amount', 'Status', 'Notes'])
    expect(fates(columns)).toEqual([
      ['Customer (key)', 'customer key'],
      ['Order date', 'order_date value'],
      ['Amount', 'amount value'],
      ['Status', 'unmatched'],
      ['Notes', 'unmatched'],
    ])
  })
})

describe('a file the form cannot read', () => {
  // Every create of an order needs its customer, its date and its amount:
  // a file with no column for one would have every line refused alike, so
  // it is refused once, naming each -- here the amount, and the customer,
  // which no column names. A column of the customer's labels would fill it
  // (0184). Watched failing with the check left out: the columns read,
  // `ok: true`.
  test('is refused once for a field every create needs and no column fills', () => {
    expect(english(linesColumns(PG, ORDER.form, ORDER.bindings, ORDER_POLICY, CLERK, ['Order date', 'Notes']))).toEqual({
      ok: false,
      code: 'file-columns',
      message: 'The file’s columns cannot be given to this form’s fields.',
      problems: [
        'Customer (customer): every record this form creates needs it, and no column of the file writes it.',
        'Amount (amount): every record this form creates needs it, and no column of the file writes it.',
      ],
    })
  })

  // A form that offers no create, and a person who may not create, are
  // refused as a create would refuse them, before any column is read: the
  // map here is a column short, which would otherwise be the refusal.
  // Watched failing with each check left out: `file-columns`, "The map
  // gives 1 columns where the file has 2."
  test('is refused as a create is, where the form offers none or the person may not create, before any column is read', () => {
    const short: LinesMap = [{ field: 'order_date', holds: 'value' }]
    const createless: FormBindings = { ...ORDER.bindings, operations: { ...ORDER.bindings.operations, create: false } }
    expect(linesColumns(PG, ORDER.form, createless, ORDER_POLICY, CLERK, ['Order date', 'Amount'], short)).toMatchObject({
      ok: false,
      code: 'operation-unavailable',
      message: 'This form does not offer create.',
    })
    expect(linesColumns(PG, ORDER.form, ORDER.bindings, ORDER_POLICY, AUDITOR, ['Order date', 'Amount'], short)).toMatchObject({
      ok: false,
      code: 'operation-denied',
    })
  })
})

describe('a caller’s map', () => {
  // A file from another program heads its columns its own way: the map
  // gives each column a field, or none, and the file is read by it alone,
  // whatever its headers say. Watched failing with the headers matched
  // when a map is given: every case of this block refused or unmatched.
  test('gives each column the field it fills, or leaves it out', () => {
    const map: LinesMap = [{ field: 'customer', holds: 'key' }, { field: 'order_date', holds: 'value' }, null, { field: 'amount', holds: 'value' }]
    const headers = ['Kunde', 'Datum', 'Farbe', 'Betrag']
    const columns = columnsOf(PG, ORDER.form, ORDER.bindings, ORDER_POLICY, CLERK, headers, map)
    expect(fates(columns)).toEqual([
      ['Kunde', 'customer key'],
      ['Datum', 'order_date value'],
      ['Farbe', 'left-out'],
      ['Betrag', 'amount value'],
    ])
    expect(lineAnswers(ORDER.bindings, columns, ['k1:1,1001', '2026-10-08', 'blue', '12.50'])).toEqual({
      customer: 'k1:1,1001',
      order_date: '2026-10-08',
      amount: '12.50',
    })
  })

  // Two columns that fill one field would leave which value is written to
  // the order of a loop. Refused, naming the field and both headers; and
  // so is a map of another length than the file, a field the form does
  // not have, and a column held as what its field cannot be.
  test('is refused where it names a field twice, or names what the form does not have', () => {
    const refused = (headers: string[], map: LinesMap) => {
      const read = english(linesColumns(PG, ORDER.form, ORDER.bindings, ORDER_POLICY, CLERK, headers, map))
      return read.ok ? [] : 'problems' in read ? read.problems : [read.message]
    }
    const base: LinesMap = [
      { field: 'customer', holds: 'key' },
      { field: 'order_date', holds: 'value' },
    ]
    expect(refused(['Kunde', 'Datum', 'Betrag', 'Summe'], [...base, { field: 'amount', holds: 'value' }, { field: 'amount', holds: 'value' }])).toEqual([
      'amount is given two columns, “Betrag” and “Summe”.',
    ])
    expect(refused(['Kunde', 'Datum'], [...base, null])).toEqual(['The map gives 3 columns where the file has 2.'])
    expect(refused(['Kunde', 'Datum', 'Farbe'], [...base, { field: 'colour', holds: 'value' }])).toEqual([
      'Column 3, “Farbe”, is given colour, which is not a field of this form.',
    ])
    expect(refused(['Kunde', 'Datum', 'Betrag'], [{ field: 'customer', holds: 'value' }, base[1] ?? null, { field: 'amount', holds: 'key' }])).toEqual([
      'Column 1, “Kunde”, is given customer as a value: customer is a lookup, whose column holds its key or its label.',
      'Column 3, “Betrag”, is given amount as a key: amount is not a lookup, and its column holds its value.',
    ])
  })

  // The map's type holds at compile time alone, and a map is a caller's,
  // one day a request's. A holding misspelt `labels` would be read as the
  // key the lookup is written from, and an entry that is neither null nor
  // a field would be thrown on: each is refused, naming its column.
  // Watched failing so: `labels` written as the customer's token, `ok:
  // true`, and `undefined` a TypeError.
  test('is refused where an entry is neither null nor a field held as a value, a key or a label', () => {
    const refused = (map: unknown[]) =>
      english(linesColumns(PG, ORDER.form, ORDER.bindings, ORDER_POLICY, CLERK, ['Kunde', 'Datum', 'Farbe', 'Betrag'], map as LinesMap))
    const problems = (...said: string[]) => ({
      ok: false,
      code: 'file-columns',
      message: 'The file’s columns cannot be given to this form’s fields.',
      problems: said,
    })
    const valid = [{ field: 'order_date', holds: 'value' }, null, { field: 'amount', holds: 'value' }]
    expect(refused([{ field: 'customer', holds: 'labels' }, ...valid])).toEqual(
      problems('Column 1, “Kunde”, is given customer as neither a value, a key nor a label.'),
    )
    expect(refused([{ field: 'customer', holds: 'key' }, undefined, { field: 7, holds: 'value' }, { field: 'amount', holds: 'Value' }])).toEqual(
      problems(
        'Column 2, “Datum”, is given neither a field nor null.',
        'Column 3, “Farbe”, is given neither a field nor null.',
        'Column 4, “Betrag”, is given amount as neither a value, a key nor a label.',
      ),
    )
  })

  // A lookup's label column and its key column are two holdings of one
  // field: the map may name both, the key then written, and may name a
  // label alone, which fills the lookup (0184). The map's type said from
  // the start which a column holds, so reading labels changed no caller.
  test('may give a lookup a label column, written where no key column is given', () => {
    const map: LinesMap = [
      { field: 'customer', holds: 'label' },
      { field: 'customer', holds: 'key' },
      { field: 'employee', holds: 'label' },
      { field: 'order_date', holds: 'value' },
      { field: 'amount', holds: 'value' },
    ]
    const columns = columnsOf(PG, ORDER.form, ORDER.bindings, ORDER_POLICY, CLERK, ['Name', 'Kunde', 'Mitarbeiter', 'Datum', 'Betrag'], map)
    expect(fates(columns)).toEqual([
      ['Name', 'label'],
      ['Kunde', 'customer key'],
      ['Mitarbeiter', 'employee label'],
      ['Datum', 'order_date value'],
      ['Betrag', 'amount value'],
    ])
  })
})

/** A table with a column of every kind a create writes, and the generator's form over it, the tenant pinned. */
const FLOAT64: NormalizedType = { kind: 'float', bits: 64 }
const FLOAT32: NormalizedType = { kind: 'float', bits: 32 }
const STAGE: NormalizedType = { kind: 'enum', name: { schema: 'sales', name: 'stage' }, labels: ['draft', 'placed'] }
const KINDS: MetadataSnapshot = snapshot('postgres', (objects: ObjectMeta[]) => {
  objects.push(
    table(
      'kinds',
      [
        col('id', 1, INT32, { generated: 'identity-always' }),
        col('tenant_id', 2, INT32),
        col('big', 3, INT64, { nullable: true }),
        col('small', 4, { kind: 'integer', min: '-32768', max: '32767' }, { nullable: true }),
        col('amount', 5, { kind: 'decimal', precision: 18, scale: 4 }, { nullable: true }),
        col('dbl', 6, FLOAT64, { nullable: true }),
        col('real', 7, FLOAT32, { nullable: true }),
        col('flag', 8, { kind: 'boolean' }),
        col('maybe', 9, { kind: 'boolean' }, { nullable: true }),
        col('day', 10, DATE, { nullable: true }),
        col('at', 11, { kind: 'time', precision: 0 }, { nullable: true }),
        col('instant', 12, { kind: 'timestamp', withTimeZone: true, precision: 6 }, { nullable: true }),
        col('uid', 13, { kind: 'uuid' }, { nullable: true }),
        col('note', 14, text(null), { nullable: true }),
        col('stage', 15, STAGE, { nullable: true }),
      ],
      { primaryKey: { name: 'pk_kinds', columns: ['id'] } },
    ),
  )
})
const KIND_FORM = generateForm(KINDS, { connection: 'erp', root: sales('kinds'), formId: 'kinds', title: 'Kinds', lookups: [], pinned: ['tenant_id'] })
const WRITTEN = KIND_FORM.bindings.fields.map((binding) => binding.field).filter((field) => field !== 'id' && field !== 'tenant_id')
const KIND_POLICY: FormPolicy = {
  version: 1,
  operations: { read: ['clerk'], create: ['clerk'], update: [] },
  fields: Object.fromEntries(
    KIND_FORM.bindings.fields.map((binding) => [binding.field, { read: ['clerk'], write: WRITTEN.includes(binding.field) ? ['clerk'] : [] }]),
  ),
  rowFilters: TENANT,
  lookups: {},
}
const KIND_HEADERS = exportColumns(
  KIND_FORM.form,
  KIND_FORM.bindings,
  KIND_FORM.bindings.fields.map((binding) => binding.field),
).headers
const KIND_COLUMNS = columnsOf(KINDS, KIND_FORM.form, KIND_FORM.bindings, KIND_POLICY, CLERK, KIND_HEADERS)

/** One line's answers, its cells given by field and every other cell NULL. */
function answersOf(cells: Readonly<Record<string, CsvCell>>): Record<string, ApiValue> {
  const line = KIND_FORM.bindings.fields.map((binding) => cells[binding.field] ?? null)
  return lineAnswers(KIND_FORM.bindings, KIND_COLUMNS, line)
}

describe('a line’s cells as answers', () => {
  // Each kind's cell becomes what its control holds -- 2.3's table: text
  // and exact numbers as text, a whole number's digits as text, which the
  // integer codec takes either way; a checkbox's true or false in any
  // case; a nullable boolean as its select's 'true' and 'false'; a float
  // as a number; NULL as null. Watched failing with `TRUE` taken only as
  // written: "TRUE" handed to the checkbox's codec.
  test('is each kind’s answer as its control holds it', () => {
    expect(
      answersOf({
        big: '9007199254740993',
        small: '-5',
        amount: '99999999999999.9999',
        dbl: '0.30000000000000004',
        real: '0.1',
        flag: 'TRUE',
        maybe: 'False',
        day: '2026-10-08',
        at: '09:30',
        instant: '2026-10-08T08:34:56Z',
        uid: 'A0EEBC99-9C0B-4EF8-BB6D-6BB9BD380A11',
        note: '',
        stage: 'placed',
      }),
    ).toEqual({
      big: '9007199254740993',
      small: '-5',
      amount: '99999999999999.9999',
      dbl: 0.30000000000000004,
      real: 0.1,
      flag: true,
      maybe: 'false',
      day: '2026-10-08',
      at: '09:30',
      instant: '2026-10-08T08:34:56Z',
      uid: 'A0EEBC99-9C0B-4EF8-BB6D-6BB9BD380A11',
      note: '',
      stage: 'placed',
    })
    expect(answersOf({ flag: 'false' })).toMatchObject({ flag: false, maybe: null, note: null, dbl: null })
  })

  // A boolean's cell is `true` or `false` alone: `1`, `yes` and a German
  // spreadsheet's `WAHR` go to the checkbox's and the three-state select's
  // codecs as the text they are, and each refuses it on its line, as it
  // refuses a form's -- never a guess at what a spreadsheet meant. Watched
  // failing with `1` and `yes` taken as true: the line planned.
  test('is a boolean’s text where the cell is not true or false, which the codec refuses', () => {
    for (const cell of ['1', 'yes', 'WAHR']) {
      expect(answersOf({ flag: cell, maybe: cell }), cell).toMatchObject({ flag: cell, maybe: cell })
      const plan = planCreate(KINDS, KIND_FORM.bindings, KIND_POLICY, CLERK, answersOf({ flag: cell, maybe: cell }), described(KINDS, KIND_FORM.bindings))
      expect(plan, cell).toMatchObject({ ok: false, code: 'invalid-values', fieldErrors: [{ field: 'flag' }, { field: 'maybe' }] })
    }
  })

  // A read cuts a time to the minute and an instant to the second (0040),
  // and the file holds each as read, so a record created from it holds no
  // seconds and no fraction its source had; a cell holding them, typed by
  // hand, is refused on its line by the codec, as a form's answer is, not
  // cut in silence. Watched failing with the time cut to five characters
  // and the fraction dropped: the line planned.
  test('is a time to the minute and an instant to the second, a finer cell refused', () => {
    const plan = planCreate(
      KINDS,
      KIND_FORM.bindings,
      KIND_POLICY,
      CLERK,
      answersOf({ flag: 'true', at: '09:30:45', instant: '2026-10-08T08:34:56.123Z' }),
      described(KINDS, KIND_FORM.bindings),
    )
    expect(plan).toMatchObject({
      ok: false,
      code: 'invalid-values',
      fieldErrors: [
        { field: 'at', code: 'not-a-time' },
        { field: 'instant', code: 'not-an-instant' },
      ],
    })
  })

  // A float's cell is a number only where it is one by the export's own
  // pattern: `parseFloat` reads `12.5kg` as 12.5 and `0x10` as 0, and
  // `Number` reads `0x10` as 16 and ` 1` as 1 -- each a number nobody
  // wrote. Anything else goes to the codec as the text it is, which
  // refuses it as it refuses a form's. Watched failing with the cell read
  // through parseFloat, `12.5kg` taken as 12.5, and through Number alone,
  // `0x10` taken as 16.
  test('is a float’s number only where the cell is one, and never parseFloat’s', () => {
    expect(answersOf({ dbl: '1e+21', real: '-1.5e-7' })).toMatchObject({ dbl: 1e21, real: -1.5e-7 })
    for (const cell of ['12.5kg', '0x10', ' 1', '1,5', 'NaN', 'Infinity', '-Infinity', '.5']) {
      expect(answersOf({ dbl: cell }), cell).toMatchObject({ dbl: cell })
      const plan = planCreate(KINDS, KIND_FORM.bindings, KIND_POLICY, CLERK, answersOf({ flag: 'true', dbl: cell }), described(KINDS, KIND_FORM.bindings))
      expect(plan, cell).toMatchObject({ ok: false, code: 'invalid-values', fieldErrors: [{ field: 'dbl', code: 'not-finite' }] })
    }
  })

  // A line the reader refused, or cells of another number than the
  // columns, is the caller's mistake, not a person's: thrown.
  test('throws for cells of another number than the columns', () => {
    expect(() => lineAnswers(KIND_FORM.bindings, KIND_COLUMNS, ['1'])).toThrow('1 cells under 15 columns')
  })
})

describe('a file the export made, read back and planned', () => {
  // The promise: every value the reading writes is the value the export
  // read, digit for digit -- 2^53 + 1, the largest numeric(18,4), a
  // double's 17 digits, a real's shortest spelling, an instant, a time,
  // '' apart from NULL, a formula behind its apostrophe, a line break, a
  // surrogate pair. Each stored value is written by exportText and csv.ts,
  // read by csv-read.ts and lineAnswers, and planned by planCreate, and the
  // insert carries the value stored. Watched failing with the apostrophe
  // left on (line 2, the formula), with `""` read as NULL (line 3, the
  // empty note) and with a float's cell handed on as text, which the
  // codec refuses.
  test('plans each value the export wrote, as it was stored', () => {
    const rows: Array<Record<string, ApiValue>> = [
      {
        big: '9007199254740993',
        small: '32767',
        amount: '99999999999999.9999',
        dbl: 0.30000000000000004,
        real: 0.1,
        flag: true,
        maybe: false,
        day: '2026-10-08',
        at: '09:30',
        instant: '2026-10-08T08:34:56Z',
        uid: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
        note: '=HYPERLINK("http://x","y")',
        stage: 'draft',
      },
      { big: '-9223372036854775808', small: '-1', amount: '-1.0000', dbl: 1e21, real: 1234567.9, flag: false, maybe: null, note: '', stage: null },
      { dbl: -1.5e21, real: 5e-7, flag: true, maybe: true, note: 'one\r\ntwo 🚚 Zürich', instant: null, uid: null },
    ]
    const bindingOf = new Map(KIND_FORM.bindings.fields.map((binding) => [binding.field, binding]))
    const cellsOf = (row: Record<string, ApiValue>): CsvCell[] =>
      KIND_FORM.bindings.fields.map((binding) => {
        if (binding.field === 'id') return '7'
        if (binding.field === 'tenant_id') return '1'
        const type = (bindingOf.get(binding.field) as { type: NormalizedType }).type
        return exportText(type, row[binding.field] ?? null)
      })
    const parts = [csvHeader(KIND_HEADERS), ...rows.map((row) => csvRecord(KIND_HEADERS, cellsOf(row)))]
    const file = readCsv(parts.map((part) => (part.ok ? part.text : '')).join(''))
    if (!file.ok) throw new Error(file.message)
    const columns = columnsOf(KINDS, KIND_FORM.form, KIND_FORM.bindings, KIND_POLICY, CLERK, file.headers)
    for (const [index, line] of file.lines.entries()) {
      if (!line.ok) throw new Error(line.message)
      const plan = planCreate(
        KINDS,
        KIND_FORM.bindings,
        KIND_POLICY,
        CLERK,
        lineAnswers(KIND_FORM.bindings, columns, line.cells),
        described(KINDS, KIND_FORM.bindings),
      )
      if (!plan.ok) throw new Error(`line ${String(line.line)}: ${plan.message}`)
      const planned = Object.fromEntries(plan.request.values.map((entry) => [entry.name, entry.value]))
      const stored = rows[index] as Record<string, ApiValue>
      expect(planned, `line ${String(line.line)}`).toEqual({
        tenant_id: '1',
        ...Object.fromEntries(WRITTEN.map((field) => [field, stored[field] ?? null])),
      })
    }
  })
})
