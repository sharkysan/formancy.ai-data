import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'
import { parse } from 'yaml'
import { agreementHash, readRecord, unsigned } from './check-cla.mjs'

/**
 * What Dependabot is asked to open pull requests for, and that one of them
 * can be green here (0197, after formancy.ai 0284 and its
 * dependabot.test.ts). Whether the repository's setting is on, and what
 * GitHub opens, are GitHub's, and need the network.
 */
const repo = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = (...path) => readFileSync(join(repo, ...path), 'utf8')

/** The bot's account number and name, which GitHub makes its commits' address from. */
const BOT = '49699333+dependabot[bot]@users.noreply.github.com'

const { updates } = parse(read('.github', 'dependabot.yml'))
/** The one entry of `ecosystem`. */
function updatesOf(ecosystem) {
  const found = updates.filter((update) => update['package-ecosystem'] === ecosystem)
  expect(found, `the updates of ${ecosystem}`).toHaveLength(1)
  return found[0]
}
/** Every directory an entry names. */
const directoriesOf = (update) => update.directories ?? [update.directory]
/** Whether `name` is one of `patterns`, whose only wildcard is `*`. */
const matches = (patterns, name) =>
  patterns.some((pattern) =>
    new RegExp(
      `^${pattern
        .split('*')
        .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
        .join('.*')}$`,
    ).test(name),
  )

/** Every manifest of the workspace, parsed. */
const manifests = ['packages', 'apps']
  .filter((group) => existsSync(join(repo, group)))
  .flatMap((group) => readdirSync(join(repo, group)).map((name) => join(group, name, 'package.json')))
  .filter((path) => existsSync(join(repo, path)))
  .map((path) => JSON.parse(read(path)))

describe('a pull request of Dependabot’s', () => {
  // Matched by who opened it, a commit anybody pushed onto the bot's branch
  // would come in under its name: the exemption is the bot's address alone.
  test('passes the CLA check, and one with a stranger’s commit beside the bot’s does not', () => {
    const record = readRecord(repo)
    const hash = agreementHash(read('CLA.md'))
    expect(unsigned({ authors: [BOT], record, hash })).toEqual([])
    expect(unsigned({ authors: [BOT, 'stranger@example.com'], record, hash })).toEqual([{ email: 'stranger@example.com', reason: 'unsigned' }])
  })

  // GitHub gives the bot's runs no secret. A step that fails without one makes
  // every security fix red for a reason that is not about it, which teaches
  // whoever reads it to look away.
  test('meets no step that needs a secret and does not skip itself without one', () => {
    const steps = readdirSync(join(repo, '.github', 'workflows')).flatMap((file) => {
      const workflow = parse(read('.github', 'workflows', file))
      const events = typeof workflow.on === 'string' ? [workflow.on] : Object.keys(workflow.on)
      if (!events.includes('pull_request') && !events.includes('workflow_call')) return []
      return Object.entries(workflow.jobs).flatMap(([job, { steps: own = [] }]) =>
        own.map((step) => ({ where: `${file}: ${job}: ${step.name ?? step.uses ?? step.run}`, step })),
      )
    })
    const needing = steps.filter(({ step }) => /\bsecrets\s*[.[](?!\s*'?GITHUB_TOKEN\b)/.test(JSON.stringify(step)))
    // The coverage upload is one, so the search finds what it is for.
    expect(needing.length).toBeGreaterThan(0)
    expect(needing.filter(({ step }) => !/^env\.[A-Z_]+ != ''$/.test(step.if ?? '')).map(({ where }) => where)).toEqual([])
  })
})

describe('what Dependabot is asked to keep up', () => {
  // A directory that moved is no error anybody here would see: it stops.
  test('is the packages, the actions and every image, each where it is', () => {
    expect(directoriesOf(updatesOf('npm'))).toEqual(['/'])
    expect(existsSync(join(repo, 'pnpm-lock.yaml'))).toBe(true)
    expect(directoriesOf(updatesOf('github-actions'))).toEqual(['/'])
    const images = ['packages', 'apps', 'deploy']
      .filter((group) => existsSync(join(repo, group)))
      .flatMap((group) => readdirSync(join(repo, group)).map((name) => `/${group}/${name}`))
      .filter((directory) => existsSync(join(repo, directory, 'Dockerfile')))
    const asked = updates.filter((update) => update['package-ecosystem'] === 'docker').flatMap(directoriesOf)
    expect([...asked].sort()).toEqual(images.sort())
  })

  // GitHub's security updates reach no image, so its Node waits a day alone:
  // a week would leave a flaw every request can reach standing that long.
  test('waits for a release to have been out a week, and an image’s Node a day', () => {
    for (const update of updates) {
      const image = update['package-ecosystem'] === 'docker'
      expect(update.schedule.interval, update['package-ecosystem']).toBe(image ? 'daily' : 'weekly')
      expect(update.cooldown?.['default-days'], update['package-ecosystem']).toBe(image ? 1 : 7)
    }
  })

  // Unset, it is Dependabot's five for each entry: every one of them runs every
  // gate at once, and whoever waits for a pull request of their own waits for
  // them (0203). GitHub counts a security fix apart, so none is held back.
  test('stands open three at a time for each ecosystem, and no more', () => {
    expect(updates.length).toBeGreaterThan(0)
    expect(updates.map((update) => [update['package-ecosystem'], update['open-pull-requests-limit']])).toEqual(
      updates.map((update) => [update['package-ecosystem'], 3]),
    )
  })

  // The default raises the lower bound, which is what a host may keep: a
  // weekly pull request would move it in every published package.
  test('raises no range that already admits the release', () => {
    expect(updatesOf('npm')['versioning-strategy']).toBe('increase-if-necessary')
  })

  // An entry without `update-types`, or by `versions`, takes the package's
  // security fixes away too, and says so nowhere.
  test('ignores a version by its kind and never a package whole, so a security fix is never ignored', () => {
    const ignored = updates.flatMap((update) => update.ignore ?? [])
    expect(ignored.length).toBeGreaterThan(0)
    expect(ignored.filter((entry) => entry['update-types'] === undefined || entry.versions !== undefined)).toEqual([])
  })

  // Upstream is adopted by hand (0002), and TypeScript is where Angular's
  // compiler needs it: the day the catalog's range is widened, the entry here
  // is what would keep the newer one from being offered.
  test('leaves upstream to a person and TypeScript where the catalog holds it', () => {
    const { ignore } = updatesOf('npm')
    const kinds = (name) => ignore.find((entry) => entry['dependency-name'] === name)?.['update-types']
    expect(kinds('@formancy/*')).toEqual(['version-update:semver-major', 'version-update:semver-minor', 'version-update:semver-patch'])
    expect(parse(read('pnpm-workspace.yaml')).catalog.typescript).toMatch(/^~\d+\.\d+\.\d+$/)
    expect(kinds('typescript')).toEqual(['version-update:semver-major', 'version-update:semver-minor'])
  })

  // An exact pin in a published package is there for a test or a review that
  // must follow it. In with the rest, one of them would hold every other
  // update up, week after week.
  test('keeps what a published package pins exactly out of the weekly pull request', () => {
    const { groups } = updatesOf('npm')
    const pinned = new Set(
      manifests
        .filter((manifest) => manifest.private !== true)
        .flatMap((manifest) => Object.entries(manifest.dependencies ?? {}))
        .filter(([name, range]) => /^\d+\.\d+\.\d+/.test(range) && !name.startsWith('@formancy/'))
        .map(([name]) => name),
    )
    const weekly = [...pinned].filter((name) => {
      const first = Object.entries(groups).find(([, group]) => matches(group.patterns ?? ['*'], name) && !matches(group['exclude-patterns'] ?? [], name))
      return first?.[0] === 'minor-and-patch'
    })
    expect(weekly).toEqual([])
  })

  // The wrapper is built for one release of the grid, and the host page's
  // guard refuses the two apart (0201): offered alone, as 37 first was, each
  // is a pull request that is red until somebody rewrites it.
  test('offers AG Grid’s two packages in one pull request, a major release among them', () => {
    const { groups } = updatesOf('npm')
    const host = manifests.find((manifest) => manifest.name === '@formancy/data-host')
    const packages = Object.keys(host.dependencies).filter((name) => name.startsWith('ag-grid-'))
    expect(packages.length).toBeGreaterThan(1)
    const joined = packages.map((name) => Object.entries(groups).find(([, group]) => matches(group.patterns ?? ['*'], name)))
    expect(new Set(joined.map((group) => group?.[0]))).toEqual(new Set(['ag-grid']))
    expect(groups['ag-grid']['update-types']).toBeUndefined()
  })
})
