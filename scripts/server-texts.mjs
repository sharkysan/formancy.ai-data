import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import ts from 'typescript'

/*
 * What a person at the host page reads that the page did not write (0243):
 * the refusals of the runtime plane, of data-client and of what data-core
 * reads in the browser. The page says each in its language by its English
 * (apps/host/src/german/server.ts), so a sentence reworded, or a new one, is
 * English on a German page and nothing else fails. This reads the sentences
 * out of the sources that say them.
 *
 * Which sources: every module the runtime plane's routes and data-client
 * load, followed from their imports, so a planner of a new route is read
 * without being named -- less those an administrator alone hears from.
 *
 * Which sentences, in those: a text given to `sentence()`; one with a gap,
 * wherever it stands; what is refused with, beside a code; and whatever else
 * begins and ends as a sentence does and is neither thrown nor logged. Less
 * those under a code no person causes, the shape of a body, and a few left
 * by name, each with why.
 *
 * What it cannot see: a sentence put together from parts that are none, and
 * a dependency's, but for the one of Fastify's named below.
 */

const root = join(import.meta.dirname, '..')

/** Where what a person reads begins: the routes, the limiter before them, and the client with what it hands on of data-core. */
const ENTRIES = ['packages/data-server/src/routes/runtime.ts', 'packages/data-server/src/rate-limit.ts', 'packages/data-client/src/index.ts']

/** Modules the runtime plane loads and no person hears from: a path, or a directory's, and why. */
const UNHEARD = new Map([
  ['packages/data-core/src/drift/', 'drift review’s changes, which go to an administrator and to the log'],
  ['packages/data-core/src/generate/', 'the generator’s notes and refusals'],
  ['packages/data-core/src/presentation/', 'why a presentation is refused at a write'],
  ['packages/data-core/src/policy/', 'why a policy is refused at a write'],
  ['packages/data-core/src/server.ts', 'what a release was tested on, in the studio'],
  ['packages/data-core/src/lookup/config.ts', 'why a lookup cannot be configured, which stops a publish'],
  ['packages/data-core/src/lookup/filters.ts', 'why a policy’s filter cannot be scoped'],
  ['packages/data-core/src/lookup/token.ts', 'a key’s token, which a page sends as it got it: only a link somebody cut is refused by one'],
  ['packages/data-core/src/records/token.ts', 'the same'],
  ['packages/data-core/src/records/cursor.ts', 'a list’s cursor, which a page sends as it got it'],
  ['packages/data-core/src/records/stamps.ts', 'a column that cannot hold who a host’s token names'],
  ['packages/data-core/src/actions/failure.ts', 'an adapter’s failure as the log has it'],
  ['packages/data-server/src/audit.ts', 'the audit trail’s'],
])

/** Of those directories, the modules a person does hear from: who may do what, and why a view of theirs is refused. */
const HEARD = new Set(['packages/data-core/src/policy/evaluate.ts', 'packages/data-core/src/presentation/views.ts'])

/** The codes of what no person causes: a request no page of a deployment's sends, a policy or a context an administrator wrote, an answer nobody waits for. */
export const UNREAD_CODES = new Set([
  ...['invalid-request', 'malformed', 'offset-out-of-range', 'limit-out-of-range', 'invalid-record-token', 'invalid-version', 'invalid-cursor', 'invalid-name'],
  ...['record-not-read', 'invalid-bindings', 'invalid-policy', 'invalid-context', 'missing-attribute', 'unstampable'],
  ...['internal', 'abandoned', 'not-kept'],
])

/** Sentences in a module a person hears from, and no person's, by their text, with why. One said no more is a finding too. */
export const LEFT = new Map([
  ['A form or lookup name that is empty, "." or ".." cannot address a route.', 'a name no menu and no published form has'],
  ['Expected text.', 'an answer that is no text, which no control and no file gives a text field'],
  ['Send an exact decimal as a string, such as "1234.56".', 'the same of a number sent as JSON has it'],
  ['This number is too large to send as a JSON number without losing digits; send it as a string.', 'the same'],
  ['No value was given.', 'an answer that is not there, which no JSON holds'],
  ["A new row's ref is 1 to 32 letters, digits, - or _.", 'the page mints it'],
  ['A ref names one new row of the save.', 'the same'],
  ['a delete has no lookup to search', 'no page searches a lookup to delete'],
  ['${String(operation)} is not an operation this release has', 'an operation the server itself asks for'],
  ['${String(operation)} submits no values', 'the same'],
  ['The record as read is not at the version this write names.', 'the server says the record changed, in words of its own (runtime-errors.ts)'],
  ['No such record exists inside the filters.', 'the port’s, answered as No such record.'],
  [
    'These bindings were generated from a different snapshot; review the drift before planning a request from them.',
    'every version is checked for it as it is published and as it is read',
  ],
  [
    '${describeRoutine(action.routine)} is not, as this request described it, the routine ${action.name} was bound to.',
    'a drift’s change, for the log: the person is told ACTION_REFUSED',
  ],
  ['{id} has no version {version}.', 'an older version, which the administrator’s plane alone reads by its number'],
  ['The client closed the connection before the answer.', 'nobody waits for it'],
  ['FORMANCY_DATA_RATE_LIMIT is a whole number of requests a minute per client address, at least 1.', 'an operator’s, as the server starts'],
  ['Rate limit exceeded, retry in ${after}', 'a window an embedder gave in hours or days'],
])

/** A dependency's sentences a person meets, by the file that holds them. */
const DEPENDENCY = ['packages/data-server/node_modules/fastify/lib/errors.js']

/** Codes whose sentences are written where they are refused with, none of them with a gap: a write whose answer was lost, and one record named twice. */
const WITHOUT_GAPS = new Set(['unknown-outcome', 'duplicate-record'])

const parse = (file, source) => ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true)
const read = (path) => readFileSync(join(root, path), 'utf8')
const posix = (path) => path.replaceAll('\\', '/')

/** data-core's exports, by the module each is from: what an import of the package loads. */
function exportsOf(index) {
  const found = new Map()
  for (const statement of parse(index, read(index)).statements) {
    if (!ts.isExportDeclaration(statement) || statement.isTypeOnly || statement.exportClause === undefined) continue
    for (const { name } of statement.exportClause.elements) found.set(name.text, statement.moduleSpecifier.text)
  }
  return found
}

/** The modules `entries` load, types aside, as paths from the repository's root. */
export function loaded(entries = ENTRIES) {
  const core = 'packages/data-core/src/index.ts'
  const exported = exportsOf(core)
  const seen = new Set()
  const beside = (from, specifier) => posix(join(dirname(from), specifier.replace(/\.js$/, '.ts')))
  const visit = (path) => {
    if (seen.has(path)) return
    seen.add(path)
    for (const statement of parse(path, read(path)).statements) {
      const isImport = ts.isImportDeclaration(statement)
      if ((!isImport && !ts.isExportDeclaration(statement)) || statement.moduleSpecifier === undefined) continue
      const clause = isImport ? statement.importClause : statement
      if (clause?.isTypeOnly || clause?.phaseModifier === ts.SyntaxKind.TypeKeyword) continue
      const specifier = statement.moduleSpecifier.text
      if (specifier.startsWith('.')) visit(beside(path, specifier))
      if (specifier !== '@formancy/data-core') continue
      const named = (isImport ? clause.namedBindings : clause.exportClause)?.elements ?? []
      for (const one of named) if (!one.isTypeOnly) visit(beside(core, exported.get((one.propertyName ?? one.name).text)))
    }
  }
  entries.forEach(visit)
  return [...seen].sort()
}

/** The modules a person hears from. */
export const heard = () => loaded().filter((path) => HEARD.has(path) || ![...UNHEARD.keys()].some((unheard) => path.startsWith(unheard)))

const CODE = /^[a-z]+(?:-[a-z]+)*$/
const GAP = /\{\w+\}/
const SENTENCE = /^[\p{Lu}“].* .*[.?]$/su
/** The shape of a body or a map, `{ record, version }`, which is told to whoever wrote the request. */
const SHAPE = /\{ .+ \}/s
/** Calls whose words no person reads: a log's, `lost`'s among them, which says a lost answer there; a header's; and what only joins two sentences. */
const UNREAD_CALLS = new Set(['info', 'warn', 'error', 'debug', 'lost', 'header', 'join'])

const COMPARED = new Set([ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsEqualsToken])

const literalOf = (node) => (node !== undefined && ts.isStringLiteralLike(node) ? node.text : null)

/** What stands around `node` that says whether a person reads it: the text of a `sentence()`, a refusal and its code, or neither; `null` where nobody does. */
function place(node) {
  let refused
  for (let at = node; at.parent !== undefined; at = at.parent) {
    const { parent } = at
    if (ts.isImportDeclaration(parent) || ts.isExportDeclaration(parent) || ts.isTypeNode(parent) || ts.isThrowStatement(parent)) return null
    if (ts.isNewExpression(parent)) return null
    // Compared, or the name of an entry: not said.
    if (ts.isElementAccessExpression(parent) && at === parent.argumentExpression) return null
    if (ts.isBinaryExpression(parent) && COMPARED.has(parent.operatorToken.kind)) return null
    if (ts.isConditionalExpression(parent) && at === parent.condition) return null
    if (ts.isPropertyAssignment(parent) && at === parent.name) return null
    if (ts.isPropertyAssignment(parent) && refused === undefined && parent.name.getText() === 'message') {
      const code = parent.parent.properties.find((one) => ts.isPropertyAssignment(one) && one.name.getText() === 'code')
      refused = { code: literalOf(code?.initializer) }
    }
    if (ts.isCallExpression(parent) && at !== parent.expression) {
      const called = ts.isPropertyAccessExpression(parent.expression) ? parent.expression.name.text : parent.expression.getText()
      const before = parent.arguments.slice(0, parent.arguments.indexOf(at))
      if (UNREAD_CALLS.has(called)) return null
      if (called === 'sentence') {
        if (before.length > 0) return null
        // The code it is refused with is around the call.
        const around = place(parent)
        return around === null || UNREAD_CODES.has(around.code) ? null : { text: true, code: null }
      }
      // filter.ts and list-query.ts name the code by the helper.
      if (called === 'malformed') return { code: 'malformed' }
      const code = before.map(literalOf).find((one) => one !== null && CODE.test(one))
      if (refused === undefined && code !== undefined) refused = { code }
    }
    if (ts.isFunctionLike(parent) || ts.isStatement(parent)) break
  }
  return refused ?? { code: undefined }
}

/** The sentences of `source` a person may read: each its line, its text, and `whole`, whether it is one text or put together where it is said. */
export function sentences(file, source) {
  const tree = parse(file, source)
  const found = []
  const visit = (node) => {
    const template = ts.isTemplateExpression(node)
    if (template || ts.isStringLiteralLike(node)) {
      const text = template ? node.getText(tree).slice(1, -1) : node.text
      const at = place(node)
      const refused = at !== null && at.code !== undefined
      const isRead =
        at !== null &&
        !UNREAD_CODES.has(at.code) &&
        !SHAPE.test(text) &&
        (at.text === true || (!template && GAP.test(text) && / /.test(text)) || (refused && / /.test(text)) || SENTENCE.test(text))
      if (isRead) found.push({ line: tree.getLineAndCharacterOfPosition(node.getStart(tree)).line + 1, text, whole: !template })
      return
    }
    ts.forEachChild(node, visit)
  }
  visit(tree)
  return found
}

/** Whether a refusal's `message` at `node` becomes another's as it is: beside a code or an `ok` in an object, or as what a call refuses with. */
function copiedAt(node) {
  const { parent } = node
  if (ts.isCallExpression(parent)) return ['refuse', 'refused'].includes(parent.expression.getText())
  return ts.isPropertyAssignment(parent) && parent.parent.properties.some((one) => ['code', 'ok'].includes(one.name?.getText()))
}

/** Where `source` refuses with another refusal's `message` alone, which leaves what the sentence is made of behind: its line, and the expression. */
export function copies(file, source) {
  const tree = parse(file, source)
  const found = []
  const visit = (node) => {
    if (ts.isPropertyAccessExpression(node) && node.name.text === 'message' && copiedAt(node)) {
      const at = place(node)
      if (at !== null && at.code !== undefined && !UNREAD_CODES.has(at.code) && !WITHOUT_GAPS.has(at.code))
        found.push({ line: tree.getLineAndCharacterOfPosition(node.getStart(tree)).line + 1, text: node.getText(tree) })
    }
    ts.forEachChild(node, visit)
  }
  visit(tree)
  return found
}

/** Every string literal of the modules a person hears from, and of a dependency's: what says whether a text is still said. */
export function saidTexts() {
  const found = new Set()
  for (const path of [...heard(), ...DEPENDENCY]) {
    const visit = (node) => {
      if (ts.isStringLiteralLike(node)) found.add(node.text)
      ts.forEachChild(node, visit)
    }
    visit(parse(path, read(path)))
  }
  return found
}

/** Every refusal, in the modules a person hears from, that hands on another's words without what they are made of. */
export const copied = () => heard().flatMap((path) => copies(path, read(path)).map(({ line, text }) => `${path}:${String(line)} ${text}`))

/** Every sentence a person may read: where it is said, its text, and whether it is one text. */
export const readSentences = () =>
  heard().flatMap((path) => sentences(path, read(path)).map(({ line, ...rest }) => ({ at: `${path}:${String(line)}`, ...rest })))

// `node scripts/server-texts.mjs`: every sentence a person may read, by where it is said.
if (process.argv[1]?.endsWith('server-texts.mjs')) {
  for (const { at, text, whole } of readSentences()) if (!LEFT.has(text)) console.log(`${at} ${whole ? '' : '[put together] '}${text}`)
}
