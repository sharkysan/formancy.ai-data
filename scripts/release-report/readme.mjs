// The blocks that say what the repository is tested on (0035): a table on
// the guide's page *What it is tested on*, docs/guide/tested-on.md, which the
// README links (0154), and one line in each adapter's README, rendered from
// `testedOn()` -- what the checkout itself says -- in scripts/generated-block.mjs's
// grammar.
//
// `node scripts/release-report/readme.mjs --write` rewrites the three blocks
// after a dependency or an image changes; without `--write` it lists the
// documents whose block is stale and exits 1. tested-on.test.mjs fails until
// they match, naming this command. They hold static facts only: what a run
// answered -- each server's own build and digest, any other image a test
// started, the Node and each browser it launched -- is the release report's,
// from that run.

import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { browserName } from '../browsers.mjs'
import { readBlock, replaceBlock } from '../generated-block.mjs'
import { testedOn } from './tested-on.mjs'

const repo = join(dirname(fileURLToPath(import.meta.url)), '..', '..')

export const GENERATOR = 'scripts/release-report/readme.mjs'

/** The page that holds the table: the guide's *What it is tested on* (0154). */
export const TABLE = 'docs/guide/tested-on.md'

/** The engines' names as a reader knows them; a third engine without one fails here, not silently. */
const ENGINE_NAMES = { postgres: 'PostgreSQL', sqlserver: 'SQL Server' }

const code = (text) => `\`${text}\``
/** A table cell: a `|` inside one would end it. */
const cell = (text) => String(text).replaceAll('|', '\\|')
const engineName = (engine) => {
  const name = ENGINE_NAMES[engine]
  if (name === undefined) throw new Error(`readme.mjs has no name for the engine ${engine}`)
  return name
}

/** A list in prose: `a`, `a and b`, `a, b and c`. */
const prose = (items) => (items.length <= 1 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`)

/** How a runtime dependency is declared: its range, or its parent's range for it. */
function declared(entry) {
  if (entry.under === undefined) return code(entry.range)
  return entry.range === null ? `whatever ${code(entry.under)} brings` : `${code(entry.range)}, by ${code(entry.under)}`
}

/** Versions of a tool, each with where it is loaded when they differ. */
function versions(tool) {
  if (tool.versions.length === 1) return tool.versions[0].version
  return tool.versions.map(({ version, from }) => `${version} (${from.join(', ')})`).join('; ')
}

/**
 * The images of `engine`'s matrix past its default (0067), grouped by the
 * suites the test-images job runs on them: `[[packages, images]]`. Throws
 * for an image of the matrix no leg runs, which has no suite to name.
 */
function legsOf(facts, engine) {
  const groups = new Map()
  for (const image of facts.matrix[engine].slice(1)) {
    const packages = facts.legs
      .filter((leg) => leg.image === image)
      .map((leg) => leg.package)
      .sort()
    if (packages.length === 0) throw new Error(`${image} is an image of the matrix that no leg of the test-images job runs`)
    const key = JSON.stringify(packages)
    groups.set(key, [packages, [...(groups.get(key)?.[1] ?? []), image]])
  }
  return [...groups.values()]
}

/**
 * The table's engine cell: the default, the suites that also run on each
 * other image of the matrix, and that an image outside it one file names is
 * not one the release is tested with (0067 narrows 0003).
 */
function engineCell(facts, engine) {
  const also = legsOf(facts, engine).map(([packages, images]) => `; ${prose(packages.map(code))} also on ${prose(images.map(code))}`)
  return `${code(facts.images[engine])}${also.join('')}; an image outside the matrix that one file names shows only what that file shows`
}

/**
 * The table's row for the products a snapshot recognises and no test runs
 * on (0073), from data-core's UNTESTED_PRODUCTS: Azure SQL Database and
 * Managed Instance, which before it the README did not name at all. Its
 * cell sits under "Tested with", so it opens with "None" and names the
 * products after, never first. No row when every product is tested, rather
 * than an empty one.
 */
function untestedRows(facts) {
  if (facts.untested.length === 0) return []
  const are = facts.untested.length === 1 ? 'is' : 'are'
  return [['**Recognised, not tested**', `None: ${prose(facts.untested.map(({ name }) => name))} ${are} recognised by a snapshot and called not tested`, '']]
}

/**
 * The table's row for the ways into SQL Server (0074), from data-sqlserver's
 * SQLSERVER_LOGINS: under "Tested with", the logins a test logs in with,
 * then the others, said as accepted and not tested -- the Entra principals,
 * which an allowlist may name and no test logs in as.
 */
function loginRow(facts) {
  const tested = facts.logins.filter((login) => login.tested).map((login) => login.name)
  const untested = facts.logins.filter((login) => !login.tested).map((login) => login.name)
  const said = untested.length === 0 ? '' : `; ${prose(untested)} ${untested.length === 1 ? 'is' : 'are'} accepted and not tested`
  return ['**SQL Server logins**', `${tested.length === 0 ? 'None' : prose(tested)}${said}`, '']
}

/** The Node the workflows' jobs `takes` by id set up: one, as a rule, but for the install gate's, the lowest major the floor admits (0200). */
function ciNode(facts, takes) {
  return [...new Set(facts.node.ci.filter((entry) => takes(entry.job)).map((entry) => entry.version))].join(', ')
}

/** The tested-on page's block: one table, every row derived. */
export function readmeTable(facts) {
  const rows = [
    ...facts.engines.map((engine) => [`**${engineName(engine)}**`, engineCell(facts, engine), '']),
    ...untestedRows(facts),
    loginRow(facts),
    ...facts.runtime.map((entry) => [
      entry.under === undefined ? `${code(entry.name)}, by ${code(entry.package)}` : `${code(entry.name)}, under ${code(entry.under)}`,
      entry.loaded,
      declared(entry),
    ]),
    ...facts.upstream.map((entry) => [
      `${code(entry.name)}${entry.direct ? '' : ' (transitive)'}`,
      entry.version,
      entry.declared === null ? '' : code(entry.declared),
    ]),
    ['Node, the workspace', '', facts.node.engines === null ? 'nothing' : code(facts.node.engines)],
    [
      'Node, the server image',
      [...new Set(facts.node.dockerfile)].map(code).join(', ') +
        (new Set(facts.node.dockerfile).size === 1 && facts.node.dockerfile.length > 1 ? ', every stage' : ''),
      '',
    ],
    ['Node, CI', `${ciNode(facts, (job) => job !== 'install')}, and the install gate ${ciNode(facts, (job) => job === 'install')}`, ''],
    [
      facts.packageManager.name,
      `${facts.packageManager.version}, which CI installs with npm`,
      `${code(facts.packageManager.declared)}, the root's \`packageManager\``,
    ],
    ...facts.browser.pins.map((pin) => [
      browserName(pin.browser),
      `${pin.browserVersion}, the ${pin.name} Playwright ${facts.browser.playwright} pins (revision ${pin.revision})`,
      '',
    ]),
    ...facts.tooling.map((tool) => [code(tool.name), versions(tool), '']),
  ]
  return [
    '| | Tested with | Declared as |',
    '| --- | --- | --- |',
    ...rows.map((row) => `| ${row.map(cell).join(' | ')} |`),
    '',
    `What a run actually answered — each server’s own version and image digest, every other image a test started, the Node and ${facts.browser.pins.length === 1 ? browserName(facts.browser.pins[0].browser) : 'each browser'} it launched — is in the report every CI run produces and every release attaches, signed.`,
  ].join('\n')
}

/** An adapter README's block: the image its suites start and the drivers they load, with how the package is published. */
export function adapterLine(facts, engine) {
  const drivers = facts.runtime.filter((entry) => entry.package === `@formancy/data-${engine}`)
  if (drivers.length === 0) throw new Error(`@formancy/data-${engine} declares no runtime dependency, so its README has no driver to name`)
  const named = drivers.map((entry) =>
    entry.under === undefined
      ? `${code(entry.name)} ${entry.loaded} (published as ${code(entry.range)})`
      : `the ${code(entry.name)} ${entry.loaded} under it (${declared(entry)})`,
  )
  const again = legsOf(facts, engine)
    .filter(([packages]) => packages.includes(`@formancy/data-${engine}`))
    .flatMap(([, images]) => images)
  const ci = again.length === 0 ? '' : `; CI runs them again on ${prose(again.map(code))}, each named in ${code(facts.imagesVariable)}`
  return `The suites start ${code(facts.images[engine])}, or the image a file names for a fact of its own, through ${prose(named)}${ci}.`
}

/** Every document with a block of this generator, and the body it should hold. */
export function documents(facts) {
  return [
    { file: TABLE, body: readmeTable(facts) },
    ...facts.engines.map((engine) => ({ file: `packages/data-${engine}/README.md`, body: adapterLine(facts, engine) })),
  ]
}

/** The documents whose block differs from what `facts` renders: `{ file, current, next }`. */
export function stale(facts, root = repo) {
  return documents(facts).flatMap(({ file, body }) => {
    const current = readFileSync(join(root, file), 'utf8')
    return readBlock(current, GENERATOR) === body ? [] : [{ file, current, next: replaceBlock(current, GENERATOR, body) }]
  })
}

// `node scripts/release-report/readme.mjs [--write]`
if (process.argv[1]?.replaceAll('\\', '/').endsWith('scripts/release-report/readme.mjs')) {
  const differing = stale(await testedOn(repo))
  if (process.argv.includes('--write')) {
    for (const { file, next } of differing) writeFileSync(join(repo, file), next, 'utf8')
    console.log(differing.length === 0 ? 'every tested-on block is current' : `rewrote ${differing.map(({ file }) => file).join(', ')}`)
  } else if (differing.length > 0) {
    console.error(`stale: ${differing.map(({ file }) => file).join(', ')}; run node scripts/release-report/readme.mjs --write`)
    process.exitCode = 1
  } else {
    console.log('every tested-on block is current')
  }
}
