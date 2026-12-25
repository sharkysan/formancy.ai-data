/*
 * A consumer that knows nothing about the workspace.
 *
 * Copied into a temporary npm project by install-test.mjs, installed from the
 * packed tarballs, type-checked with skipLibCheck OFF and run under Node. What
 * is on trial is that the published entry points resolve, with the types that
 * shipped. Connecting to a database is the integration suites' business.
 */
import { createHmac, randomBytes } from 'node:crypto'
import {
  completeFilterLine,
  createDataClient,
  csvHeader,
  csvRecord,
  EXPORT_MAX_BYTES,
  exportFileName,
  fieldHeading,
  fieldProblems,
  LIST_PAGE_SIZE,
  lookupSources,
  parseFilterLine,
  printFilterLine,
  readLinesFile,
  recordKey,
  REQUEST_BODY_MAX_BYTES,
  sourceNames,
} from '@formancy/data-client'
import type {
  CreateLinesOutcome,
  DeleteOutcome,
  FilterLineRead,
  FormMenu,
  LineField,
  LinesFile,
  LinesFileRefusal,
  Outcome,
  PublishedForm,
  RecordFile,
  RecordList,
  Refusal,
} from '@formancy/data-client'
import { DATABASE_KINDS, isDatabaseKind, reachesPast } from '@formancy/data-core'
import type { CascadeRule, DatabaseAdapter, DatabaseKind, FormPolicy } from '@formancy/data-core'
import { createIdentityVerifier, KeySet, readKeySet } from '@formancy/data-identity'
import type { HostIdentity, IdentityOutcome } from '@formancy/data-identity'
import { connectPostgres, createPostgresAdapter } from '@formancy/data-postgres'
import {
  createIdentityVerifier as serverIdentityVerifier,
  DRIVER_FACTORIES,
  KeySet as ServerKeySet,
  KeySetRefusal as ServerKeySetRefusal,
} from '@formancy/data-server'
import type { AdminAuditEvent, AuditEvent, AuditSink, RuntimeAuditEvent } from '@formancy/data-server'
import { connectSqlServer, createSqlServerAdapter } from '@formancy/data-sqlserver'
import type { FormSchema } from '@formancy/spec'

// Each factory's parameter is the driver's own type, which has to resolve from
// the consumer's node_modules for this file to type-check at all -- the case a
// devDependency on a types package would get wrong.
const factories: Record<DatabaseKind, (driver: never) => DatabaseAdapter> = {
  postgres: createPostgresAdapter,
  sqlserver: createSqlServerAdapter,
}

// Each adapter opens its own connections from its own copy of the driver, and
// the server opens every connection through them (0025). A tarball whose
// server cannot resolve an adapter, or an adapter that stopped exporting its
// connect function, fails here rather than at a host's first request.
const connects = { postgres: connectPostgres, sqlserver: connectSqlServer }

for (const kind of DATABASE_KINDS) {
  if (!isDatabaseKind(kind)) throw new Error(`${kind} is not a database kind`)
  if (typeof factories[kind] !== 'function') throw new Error(`no adapter factory for ${kind}`)
  if (typeof connects[kind] !== 'function') throw new Error(`no connect function for ${kind}`)
  if (typeof DRIVER_FACTORIES[kind] !== 'function') throw new Error(`the server has no driver for ${kind}`)
}

// The client's declarations name only what Node's own types declare too --
// `fetch`, `AbortSignal` -- and FormSchema, which resolves from the client's
// dependency on @formancy/spec. A declaration that named a DOM-only type, or a
// spec the consumer does not have, fails the type check above this line.
const refusal: Refusal = {
  ok: false,
  status: 422,
  code: 'invalid-values',
  message: 'A selection is not one of the options.',
  fieldErrors: [{ field: 'customer', code: 'not-an-option', message: 'This is not one of the options this form offers.' }],
}
const outcome: Outcome<PublishedForm> = refusal
if (outcome.ok || fieldProblems(outcome)['customer']?.[0] !== 'This is not one of the options this form offers.') {
  throw new Error('fieldProblems did not give the server sentence for customer')
}

// The audit trail is one union of two planes (0033), and a sink reads a
// plane's own fields only after narrowing on `plane`. A package that stopped
// exporting either plane's event, or a union that no longer narrowed, fails
// the type check above this line; one whose events lost `plane` fails here.
const heard: string[] = []
const sink: AuditSink = (event: AuditEvent) => {
  if (event.plane === 'runtime') {
    const runtime: RuntimeAuditEvent = event
    heard.push(`runtime ${runtime.record ?? 'no record'}`)
  } else {
    const admin: AdminAuditEvent = event
    heard.push(`admin ${admin.connection ?? 'no connection'}`)
  }
}
await sink({
  at: 't',
  plane: 'runtime',
  actor: null,
  operation: 'read',
  form: 'order',
  formVersion: null,
  status: 401,
  outcome: 'unauthenticated',
  record: null,
  rows: null,
  moved: null,
})
await sink({
  at: 't',
  plane: 'admin',
  actor: 'a',
  operation: 'publish',
  connection: 'erp',
  form: 'order',
  formVersion: 1,
  expectedBase: null,
  restoredFrom: null,
  draft: null,
  object: null,
  status: 201,
  outcome: 'ok',
})
if (heard.join() !== 'runtime no record,admin erp') throw new Error('an audit sink did not tell the planes apart')

const form: FormSchema = {
  specVersion: '3',
  id: 'order',
  title: 'Order',
  model: { fields: [{ key: 'customer', type: 'select', optionsSource: 'order.customer' }] },
}
if (sourceNames(form).join() !== 'order.customer') throw new Error('sourceNames did not name order.customer')

// A name that cannot be one path segment is refused before a request, so the
// stub is never called: the published code carries the guard, not only the source.
let fetched = 0
const client = createDataClient({
  token: () => 'unused',
  base: 'http://127.0.0.1:9',
  fetch: async () => {
    fetched += 1
    throw new Error('fetch must not be called')
  },
})
const dotted = await client.form('..')
if (dotted.ok || dotted.code !== 'invalid-name' || fetched !== 0) throw new Error('form("..") was not refused before a request')
if (Object.keys(lookupSources(client, 'order', form, 'create')).join() !== 'order.customer') throw new Error('lookupSources did not name order.customer')

// A page of records (0044): the client's list, its answer's type and the page
// bound it re-exports, through the published entry points -- a value the
// client re-exports from the core, which a type-only re-export would lose.
const page: Outcome<RecordList> = await client.list('..', { limit: LIST_PAGE_SIZE })
if (page.ok || page.code !== 'invalid-name' || fetched !== 0 || !Number.isSafeInteger(LIST_PAGE_SIZE))
  throw new Error('list("..") was not refused before a request')

// The menu (0045): the client's forms() and its answer's type through the
// published entry points, read from a stub that answers as the server does --
// a reply checked by a guard the published code carries, not only the source.
const menuClient = createDataClient({
  token: () => 'unused',
  base: 'http://127.0.0.1:9',
  fetch: async () =>
    new Response(
      JSON.stringify({
        forms: [
          { id: 'order', title: 'Order', group: 'Sales', operations: ['read'], children: [{ form: 'order-line', field: 'order', one: false, when: null }] },
        ],
      }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    ),
})
const menu: Outcome<FormMenu> = await menuClient.forms()
if (!menu.ok || menu.value.forms[0]?.children[0]?.field !== 'order') throw new Error('forms() did not read the menu')

// A deletion (0050): the client's delete() and its outcome's type through the
// published entry points, read from a stub that answers as the server does --
// a reply held to the deletion's shape by a guard the published code carries.
const deleteClient = createDataClient({
  token: () => 'unused',
  base: 'http://127.0.0.1:9',
  fetch: async () => new Response(JSON.stringify({ record: 'k1:7', deleted: true }), { status: 200, headers: { 'content-type': 'application/json' } }),
})
const deleted: DeleteOutcome = await deleteClient.delete('order', { record: 'k1:7', version: '1' })
if (!deleted.ok || deleted.value.record !== 'k1:7' || deleted.value.deleted !== true) throw new Error('delete() did not read the deletion')

// A file of records (0079): the client's exportRecords, its answer's type
// and the size budget and file name it re-exports -- the name a page says
// before the file arrives (0080) -- through the published entry points --
// read from a stub that answers as the server does, so the published code's
// own check of the content type, and the name it saves under, are on trial.
// The bytes are compared, not Blob.text(), which takes the byte-order mark off.
const csv = '\uFEFFId,Name\r\n7,Muster AG\r\n'
const exportClient = createDataClient({
  token: () => 'unused',
  base: 'http://127.0.0.1:9',
  fetch: async () => new Response(csv, { status: 200, headers: { 'content-type': 'text/csv; charset=utf-8' } }),
})
const file: Outcome<RecordFile> = await exportClient.exportRecords('order', { search: 'Muster' })
const bytes = file.ok ? Buffer.from(await file.value.file.arrayBuffer()) : Buffer.alloc(0)
if (!file.ok || file.value.name !== 'order.csv' || !bytes.equals(Buffer.from(csv, 'utf8')) || !Number.isSafeInteger(EXPORT_MAX_BYTES))
  throw new Error('exportRecords() did not read the file')
if (exportFileName('order') !== file.value.name) throw new Error('exportFileName() is not the name exportRecords() saves under')

// A file's lines (0183): the client's reader of a file a person chose and
// its createLines, with their outcomes' types and the body limit the pages
// are cut under, through the published entry points -- the bytes decoded
// and read, the page sent, and the answer read from a stub that answers as
// the server does, by the published code's own checks.
const linesFile: LinesFile | LinesFileRefusal = await readLinesFile(new Blob([csv]))
const linesPage = linesFile.ok ? linesFile.pages[0] : undefined
if (linesPage?.lines[0]?.cells[1] !== 'Muster AG' || !Number.isSafeInteger(REQUEST_BODY_MAX_BYTES)) throw new Error('readLinesFile() did not read the file')
const linesClient = createDataClient({
  token: () => 'unused',
  base: 'http://127.0.0.1:9',
  fetch: async () =>
    new Response(JSON.stringify({ lines: [{ line: 2, sent: true, status: 201, body: { record: 'k1:7', version: '1', answers: { name: 'Muster AG' } } }] }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    }),
})
const createdLines: CreateLinesOutcome = await linesClient.createLines('order', linesPage)
if (!createdLines.ok || createdLines.value[0]?.line !== 2 || !createdLines.value[0].outcome.ok) throw new Error('createLines() did not read the lines created')

// The export's own writer (0185), which a host page writes a file of the
// lines it did not create with, read back by the client's reader: a NULL
// apart from the empty text, through the published entry points.
const notCreatedHeader = csvHeader(['Name', '(not created)'])
const notCreatedLine = csvRecord(['Name', '(not created)'], [null, ''])
if (!notCreatedHeader.ok || !notCreatedLine.ok) throw new Error('csvHeader() or csvRecord() refused a plain file')
const notCreated = await readLinesFile(new Blob([notCreatedHeader.text, notCreatedLine.text]))
if (!notCreated.ok || notCreated.lines[0]?.ok !== true || notCreated.lines[0].cells[0] !== null || notCreated.lines[0].cells[1] !== '')
  throw new Error('readLinesFile() did not read back what csvHeader() and csvRecord() wrote')

if (fieldHeading({ key: 'order', label: { $t: 'order.label' } }) !== 'order')
  throw new Error('fieldHeading() named a message reference by anything but its key')

// A record's token as a page says it, through data-core's decoder.
if (recordKey('k1:1,2') !== '1, 2') throw new Error('recordKey() did not say the key its token names')

// The filter line a host page types a grid's filter in, read in the
// browser, written back from its terms and completed at the caret.
const lineFields: LineField[] = [{ field: 'amount', label: 'Amount', operators: ['equals', 'range'], input: 'decimal' }]
const line: FilterLineRead = parseFilterLine('amount > 1000', lineFields)
if (!line.ok || printFilterLine(line.filter, lineFields) !== 'amount > 1000')
  throw new Error('parseFilterLine() and printFilterLine() did not read a line back')
if (completeFilterLine('am', 2, lineFields).options[0]?.insert !== 'amount ') throw new Error('completeFilterLine() did not offer the field begun')

// What a delete may act through (0051): a policy that names a key with its
// action, typed by what the published core declares, and the core's own
// reading of a reach that goes past its root.
const lines: CascadeRule = { table: { schema: 'sales', name: 'order_line' }, foreignKey: 'fk_order_line_order', onDelete: 'cascade' }
const cascading: FormPolicy = {
  version: 1,
  operations: { read: ['clerk'], create: [], update: [], delete: ['clerk'] },
  fields: {},
  rowFilters: [],
  lookups: {},
  cascades: [lines],
}
if (!reachesPast({ removed: [{ schema: 'sales', name: 'order' }, lines.table], cleared: [] }) || cascading.cascades?.length !== 1)
  throw new Error('reachesPast() did not read a reach past its root')

// The host's identity (0091): a package of its own, which another product
// verifies the server's tokens with, and which the server re-exports. A
// token signed here with node:crypto alone is verified under a JSON Web Key
// Set through both packages' published code. A second copy of data-identity
// -- bundled into the server's dist, or installed beneath it -- would brand
// sets of its own, and the server's verifier would refuse every set that
// data-identity's readKeySet made, and its KeySetRefusal another class.
const secret = randomBytes(32)
const set = readKeySet(JSON.stringify({ keys: [{ kty: 'oct', kid: 'host-1', alg: 'HS256', k: secret.toString('base64url') }] }), 'HS256')
const part = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')
const signed = `${part({ alg: 'HS256', typ: 'JWT', kid: 'host-1' })}.${part({ sub: 'clerk-7', iss: 'https://host.example', aud: 'formancy-data', exp: Math.floor(Date.now() / 1000) + 60, roles: ['clerk'], tid: 3 })}`
const token = `${signed}.${createHmac('sha256', secret).update(signed).digest('base64url')}`
for (const make of [createIdentityVerifier, serverIdentityVerifier]) {
  const verify = await make({
    key: { kind: 'key-set', keys: () => set },
    issuer: 'https://host.example',
    audience: 'formancy-data',
    attributes: { tenant: 'tid' },
  })
  const verified: IdentityOutcome = await verify(token)
  const identity: HostIdentity | undefined = verified.ok ? verified.identity : undefined
  if (identity?.actor.id !== 'clerk-7' || identity.attributes['tenant'] !== '3')
    throw new Error(`a token was not verified under a set data-identity read: ${verified.ok ? 'another identity' : verified.reason}`)
}
let refused = false
try {
  readKeySet('{"keys":[]}', 'HS256')
} catch (error) {
  refused = error instanceof ServerKeySetRefusal
}
if (!refused || ServerKeySet !== KeySet || serverIdentityVerifier !== createIdentityVerifier)
  throw new Error('the server carries a copy of data-identity instead of re-exporting it')

console.log(
  `ok: ${DATABASE_KINDS.join(', ')}; data-client, lists, exports, a file's lines, the menu, deletion and cascades included; audit events; a host token verified through data-identity and the server alike`,
)
