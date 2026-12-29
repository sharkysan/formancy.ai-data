import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import ts from 'typescript'

/*
 * What the host page says that is not put into its language (0241): every
 * word of the page's own is a text of apps/host/src/say.ts, English where it
 * is said and in every other language under those words, so a sentence drawn
 * as it is written would stay English in a German page and nothing would
 * fail. This reads the page's sources, as TypeScript parses them, for what
 * reads as words and is not such a text.
 *
 * What it cannot see: a constant that holds a text and is drawn without
 * `t()`. The walk of the page in a made-up language does
 * (apps/host/src/language.test.tsx).
 */

/** What puts a text into words: its arguments are texts, which the type check holds. */
const SAY = new Set(['t', 'tSaid', 'tNodes', 'tCount'])

/** Calls whose strings nobody reads: they find an element, ask an address, or fail the program. */
const UNREAD_CALLS = new Set([
  'querySelector',
  'querySelectorAll',
  'closest',
  'matches',
  'useMedia',
  'matchMedia',
  'fetch',
  'setProperty',
  'getPropertyValue',
  'Error',
  'RangeError',
  'TypeError',
])

/** Attributes whose string is read by a person, whatever it looks like. */
const READ_ATTRIBUTES = new Set([
  'aria-label',
  'aria-description',
  'aria-roledescription',
  'aria-valuetext',
  'title',
  'placeholder',
  'alt',
  'label',
  'legend',
  'heading',
])

/** Attributes whose string is never read by a person. */
const UNREAD_ATTRIBUTES = new Set([
  'className',
  'd',
  'viewBox',
  'id',
  'type',
  'accept',
  'href',
  'aria-keyshortcuts',
  'aria-labelledby',
  'aria-describedby',
  'aria-controls',
  'stroke',
  'fill',
])

/** The names of keys, where a press is compared with them. */
const KEYS = new Set(['Enter', 'Escape', 'Tab', 'Home', 'End', 'PageUp', 'PageDown', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Delete', 'Backspace'])

/** What reads as words and is none of the page's: names, which are the same in every language, and two strings that are no sentence. */
const NAMES = new Map([
  ['React', 'a renderer'],
  ['Angular', 'a renderer'],
  ['Formancy Data', 'the product'],
  ['sharkysan/formancy.ai-data', 'the repository'],
  ['English', 'a language, named in itself'],
  ['Deutsch', 'a language, named in itself'],
  ['`${owner} grid`', "a key: the guard's owner of a grid (leave.ts)"],
  ['`${id}-line ${id}-help`', 'two ids (pager.tsx)'],
  ['Alt+ArrowDown', 'a shortcut, as `aria-keyshortcuts` has it (header-cell.tsx)'],
  ['Deleted', 'why a record is gone, compared and never drawn (deletion.ts)'],
  ['Closed', 'the same'],
  ['`${stem}-not-created.csv`', 'the name of a file, matched when it is made again (lines-file.ts)'],
  ['(not created)', "the head of a column of the file's, which the page reads back (lines-mapping.ts)"],
])

const LETTER = /\p{L}/u

/** Whether a string reads as words: two words with a space or a sign between them, one that begins as a sentence does, or an end of a sentence. */
function reads(text) {
  if (!LETTER.test(text)) return false
  if (/^[a-z0-9]+(?:[-_.:~/#][a-z0-9]*)*$/i.test(text) && !/^\p{Lu}\p{Ll}+$/u.test(text)) return false
  // A length, or a border or a shadow that begins with one, or one worked out: a style. A media query, a selector of an input and a type of file.
  if (/^[\d.]+(?:px|rem|em|%|fr|svh)?(?: [\d.]+px| solid | [\d.]+$|$)|^px |^min\(|^\(prefers-|^input:|^text\/csv/.test(text)) return false
  return (
    /\p{L}[ ,.;:?!…’“”]+\p{L}/u.test(text) ||
    /^\p{Lu}\p{Ll}+/u.test(text) ||
    /\p{L}[.?!…:]$/u.test(text) ||
    /^[ ,.;:]+\p{L}/u.test(text) ||
    /\p{L} $/u.test(text)
  )
}

const nameOf = (node) => (ts.isIdentifier(node) ? node.text : ts.isPropertyAccessExpression(node) ? node.name.text : '')

/** Whether `node` is where a press's key is compared: `key === 'Enter'`, a case, or a list of keys. */
function compared(node) {
  const { parent } = node
  if (ts.isCaseClause(parent)) return true
  if (ts.isArrayLiteralExpression(parent)) return parent.elements.every((one) => ts.isStringLiteral(one) && KEYS.has(one.text))
  if (!ts.isBinaryExpression(parent)) return false
  const { kind } = parent.operatorToken
  return kind === ts.SyntaxKind.EqualsEqualsEqualsToken || kind === ts.SyntaxKind.ExclamationEqualsEqualsToken
}

/** Whether a string at `node` is one nobody reads, by where it stands. */
function unread(node) {
  for (let at = node; at.parent !== undefined; at = at.parent) {
    const { parent } = at
    if (ts.isImportDeclaration(parent) || ts.isExportDeclaration(parent) || ts.isLiteralTypeNode(parent) || ts.isThrowStatement(parent)) return true
    if (ts.isExternalModuleReference(parent)) return true
    if (ts.isCallExpression(parent) && at !== parent.expression) {
      if (parent.expression.kind === ts.SyntaxKind.ImportKeyword) return true
      const called = nameOf(parent.expression)
      if (UNREAD_CALLS.has(called)) return true
      if (SAY.has(called)) return parent.arguments.indexOf(at) < (called === 'tCount' ? 3 : 1)
    }
    if (ts.isNewExpression(parent) && UNREAD_CALLS.has(nameOf(parent.expression))) return true
    if (ts.isJsxAttribute(parent)) return UNREAD_ATTRIBUTES.has(parent.name.getText())
    if (ts.isPropertyAssignment(parent) && (at === parent.name || nameOf(parent.name) === 'template')) return true
    if (ts.isStatement(parent) || ts.isJsxElement(parent)) return false
  }
  return false
}

/** Every string of `source` a person may read that is no text of the page's: its line, and what it says. */
export function unsaid(file, source, texts) {
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
  const found = []
  const add = (node, text) =>
    NAMES.has(text) || found.push({ line: tree.getLineAndCharacterOfPosition(node.getStart(tree)).line + 1, text: text.replace(/\s+/g, ' ').trim() })
  const visit = (node) => {
    if (ts.isJsxText(node)) {
      const inCode = ts.isJsxElement(node.parent) && node.parent.openingElement.tagName.getText(tree) === 'code'
      if (LETTER.test(node.text) && !inCode) add(node, node.text)
    } else if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      const attribute = ts.isJsxAttribute(node.parent) ? node.parent.name.getText(tree) : null
      if (attribute !== null && READ_ATTRIBUTES.has(attribute)) {
        if (LETTER.test(node.text)) add(node, node.text)
      } else if (reads(node.text) && !texts.has(node.text) && !unread(node) && !(KEYS.has(node.text) && compared(node))) add(node, node.text)
    } else if (ts.isTemplateExpression(node)) {
      const parts = [node.head.text, ...node.templateSpans.map((span) => span.literal.text)]
      if (parts.some((part) => reads(part)) && !unread(node)) add(node, node.getText(tree))
    }
    ts.forEachChild(node, visit)
  }
  visit(tree)
  return found
}

/** The page's own sources: neither a test nor what a test is made of, nor the words of a language. */
export const sources = (dir) => readdirSync(dir).filter((file) => /\.tsx?$/.test(file) && !/\.test\.|^test-|\.d\.ts$/.test(file))

/** The files under `german/` that hold what the page itself says: not the one that puts them together, nor the one of what the server and the libraries say, which their own sources are read for (server-texts.mjs, 0243). */
const pageFiles = (dir) => readdirSync(join(dir, 'german')).filter((file) => file !== 'index.ts' && file !== 'server.ts')

/** The gaps of a text by their names, in one order. */
export const gaps = (text) => [...text.matchAll(/\{(\w+)\}/g)].map(([, name]) => name).sort()

/** Every entry of `files` under `german/`, the page's own where none are named, as `[file, English, German]`. */
export function entries(dir, files = pageFiles(dir)) {
  return files.flatMap((file) => {
    const tree = ts.createSourceFile(file, readFileSync(join(dir, 'german', file), 'utf8'), ts.ScriptTarget.Latest, true)
    const found = []
    const visit = (node) => {
      if (ts.isPropertyAssignment(node)) found.push([file, node.name.text, node.initializer.text])
      ts.forEachChild(node, visit)
    }
    visit(tree)
    return found
  })
}

/** Every string literal of `source`: what says which texts are still said. */
export function strings(file, source) {
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
  const found = new Set()
  const visit = (node) => {
    if (ts.isStringLiteralLike(node)) found.add(node.text)
    ts.forEachChild(node, visit)
  }
  visit(tree)
  return found
}

// `node scripts/host-texts.mjs [file…]`: what is left in the files named, or in all.
if (process.argv[1]?.endsWith('host-texts.mjs')) {
  const dir = join(import.meta.dirname, '..', 'apps', 'host', 'src')
  const texts = new Set(entries(dir).map(([, english]) => english))
  const asked = process.argv.slice(2)
  let left = 0
  for (const file of asked.length === 0 ? sources(dir) : asked) {
    for (const { line, text } of unsaid(file, readFileSync(join(dir, file), 'utf8'), texts)) {
      left += 1
      console.log(`${file}:${String(line)} ${text}`)
    }
  }
  console.log(`${String(left)} left`)
}
