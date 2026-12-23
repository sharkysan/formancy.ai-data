import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, test } from 'vitest'
import { collect, keyFor } from './collect.mjs'

/**
 * collect.mjs over a workspace this file writes in a temporary directory:
 * two packages, one app with a browser gate, and the files each suite and
 * gate leaves. Docker and git are functions that answer what a machine would
 * -- collect asks them for an image's digest and the commit, nothing a test
 * here is about.
 */
let roots = []
afterEach(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true })
  roots = []
})

const T0 = Date.parse('2026-10-09T10:00:00Z')
const at = (minutes) => new Date(T0 + minutes * 60_000).toISOString()

function put(root, path, value) {
  mkdirSync(dirname(join(root, path)), { recursive: true })
  writeFileSync(join(root, path), typeof value === 'string' ? value : JSON.stringify(value))
}

const record = (overrides) => ({
  engine: 'postgres',
  image: 'postgres:17-alpine',
  version: '17.11',
  updateLevel: null,
  edition: null,
  description: 'PostgreSQL 17.11',
  compatibility: null,
  crash: null,
  caller: null,
  script: 'test-coverage',
  at: at(1),
  ...overrides,
})

/** A workspace: data-core (published) and data-host (an app with a gate), with what a run of each left. */
function workspace() {
  const root = mkdtempSync(join(tmpdir(), 'formancy-data-collect-'))
  roots.push(root)
  put(root, 'packages/data-core/package.json', { name: '@formancy/data-core', scripts: { 'test:coverage': 'vitest run --coverage' } })
  put(root, 'packages/data-core/dist/index.mjs', 'export {}\n')
  put(root, 'apps/host/package.json', {
    name: '@formancy/data-host',
    private: true,
    scripts: { 'test:coverage': 'vitest run --coverage', 'test:browser': 'node scripts/browser-test.mjs' },
  })
  put(root, 'apps/host/test-results/vitest.json', {
    success: true,
    numTotalTests: 1,
    numPassedTests: 1,
    numFailedTests: 0,
    numPendingTests: 0,
    numTodoTests: 0,
    numFailedTestSuites: 0,
    startTime: T0,
    testResults: [
      {
        name: join(root, 'apps/host/src/page.test.tsx'),
        status: 'passed',
        startTime: T0 + 1000,
        endTime: T0 + 2000,
        assertionResults: [{ fullName: 'the page loads', status: 'passed', duration: 1000, meta: {} }],
      },
    ],
    coverageMap: { 'apps/host/src/page.tsx': { s: { 0: 1 } } },
  })
  put(root, 'apps/host/coverage/coverage-summary.json', { total: { lines: { pct: 90 } }, 'src/page.tsx': {} })
  put(root, 'apps/host/test-results/browser-chromium.json', {
    gate: 'apps/host',
    asked: 'chromium',
    startedAt: at(30),
    finishedAt: at(40),
    browser: { name: 'chromium', version: '153.0.8010.12' },
    checks: { ok: 1, failed: [] },
  })
  put(root, 'apps/host/test-results/servers/test-coverage-postgres-1-1.json', record({ caller: join(root, 'apps/host/src/test-databases.ts') }))
  put(
    root,
    'apps/host/test-results/servers/test-browser-postgres-2-1.json',
    record({ script: 'test-browser', at: at(31), caller: join(root, 'apps/host/scripts/browser-test.mjs') }),
  )
  put(root, 'apps/host/test-results/servers/snapshot-postgres-3-1.json', record({ script: 'snapshot', at: at(2) }))
  put(root, 'apps/host/test-results/servers/test-coverage-postgres-4-1.json', record({ at: at(-60) }))
  put(root, '.turbo/runs/one.json', {
    execution: { startTime: T0 - 5000 },
    tasks: [{ taskId: '@formancy/data-host#test:coverage', execution: { startTime: T0 - 4000, endTime: T0 + 9000 }, cache: { status: 'MISS' } }],
  })
  return root
}

const machine = {
  env: { GITHUB_SHA: 'abc123', GITHUB_RUN_ID: '42', GITHUB_RUN_ATTEMPT: '1' },
  docker: (args) => (args[0] === 'image' ? '["postgres@sha256:b0f9"] sha256:b0f9\n' : '29.8.1\n'),
  git: () => 'abc123\n',
  now: () => new Date(T0 + 50 * 60_000),
}

describe('a job’s key', () => {
  // The artefact is named release-results-<key>, and the report expects one
  // per package with a suite, keyed as codecov-config.mjs keys it. A name
  // the report cannot match is a missing package to it.
  test('is test-<id> for a package’s suite, and carries a matrix value', () => {
    const covered = [{ path: 'apps/host', id: 'app-host', name: '@formancy/data-host' }]
    expect(keyFor({ job: 'test', pkg: '@formancy/data-host' }, covered)).toBe('test-app-host')
    expect(keyFor({ job: 'getting-started', variant: '2.20.3' }, covered)).toBe('getting-started-2.20.3')
    expect(keyFor({ job: 'verify' }, covered)).toBe('verify')
    expect(() => keyFor({ job: 'test', pkg: '@formancy/nothing' }, covered)).toThrow(/no workspace package/)
  })

  // An image leg runs one package on one image (0067): keyed by the package
  // alone, a package's legs would share a key and overwrite one another's
  // artefact; by the image alone, data-fixtures' and the adapter's legs on
  // one image would.
  test('names both the package and the image of an image leg', () => {
    const covered = [{ path: 'packages/data-postgres', id: 'data-postgres', name: '@formancy/data-postgres' }]
    expect(keyFor({ job: 'test-images', pkg: '@formancy/data-postgres', variant: 'postgres:16-alpine' }, covered)).toBe(
      'test-images-data-postgres-postgres-16-alpine',
    )
    expect(keyFor({ job: 'test-images', pkg: '@formancy/data-postgres', variant: 'mcr.microsoft.com/mssql/server:2019-latest' }, covered)).toBe(
      'test-images-data-postgres-mcr.microsoft.com-mssql-server-2019-latest',
    )
    expect(() => keyFor({ job: 'test-images', pkg: '@formancy/nothing', variant: 'postgres:16-alpine' }, covered)).toThrow(/no workspace package/)
  })

  // A suite in shards leaves a results file per shard (0164): keyed by the
  // package alone, the shards would share one artefact and the last upload
  // would replace the others. A shard vitest would refuse, or one of one,
  // which is the suite whole under another name, is refused here first.
  test('names the shard of a suite the test job runs in shards', () => {
    const covered = [{ path: 'apps/host', id: 'app-host', name: '@formancy/data-host' }]
    expect(keyFor({ job: 'test', pkg: '@formancy/data-host', shard: '1/2' }, covered)).toBe('test-app-host-1of2')
    expect(keyFor({ job: 'test', pkg: '@formancy/data-host', shard: '2/2' }, covered)).toBe('test-app-host-2of2')
    for (const shard of ['0/2', '3/2', '1/1', '1-2', '1/2/3', '']) {
      expect(() => keyFor({ job: 'test', pkg: '@formancy/data-host', shard }, covered), shard).toThrow(/is not <index>\/<count>/)
    }
    expect(() => keyFor({ job: 'verify', shard: '1/2' }, covered)).toThrow(/no --package names one/)
  })
})

describe('a test job’s results', () => {
  // The report counts what the suite ran, and which servers it started.
  // The coverage map is megabytes nobody reads; a server another script
  // started -- a snapshot capture, the browser gate -- or one from before
  // the run would be counted as this suite's.
  test('keep the suite and its own servers, and drop the coverage map', () => {
    const root = workspace()
    const result = collect({ root, job: 'test', pkg: '@formancy/data-host', ...machine })
    expect(result).toMatchObject({ schema: 1, key: 'test-app-host', commit: 'abc123', run: { id: '42', attempt: '1' }, missing: [] })
    const [suite] = result.suites
    expect(suite).not.toHaveProperty('coverageMap')
    expect(suite.files).toEqual([
      {
        file: 'apps/host/src/page.test.tsx',
        status: 'passed',
        startTime: T0 + 1000,
        endTime: T0 + 2000,
        tests: [{ name: 'the page loads', status: 'passed', durationMs: 1000, meta: {} }],
      },
    ])
    expect(suite.task).toEqual({ startTime: T0 - 4000, endTime: T0 + 9000, cache: 'MISS' })
    expect(suite.coverage).toEqual({ lines: { pct: 90 } })
    expect(result.servers).toEqual([
      expect.objectContaining({
        script: 'test-coverage',
        at: at(1),
        package: '@formancy/data-host',
        caller: 'apps/host/src/test-databases.ts',
        digest: 'postgres@sha256:b0f9',
        imageId: 'sha256:b0f9',
      }),
    ])
    expect(result.dist).toEqual([{ package: '@formancy/data-core', distHash: expect.stringMatching(/^sha256:[0-9a-f]{64}$/) }])
  })

  // An image leg's results are its suite's, as the default leg's are, under
  // the leg's key, with the image it was given.
  test('keep an image leg’s suite and servers under its key and its image', () => {
    const root = workspace()
    put(
      root,
      'apps/host/test-results/servers/test-coverage-postgres-1-1.json',
      record({ image: 'postgres:16-alpine', version: '16.15', caller: join(root, 'apps/host/src/test-databases.ts') }),
    )
    const result = collect({ root, job: 'test-images', pkg: '@formancy/data-host', variant: 'postgres:16-alpine', ...machine })
    expect(result).toMatchObject({
      key: 'test-images-app-host-postgres-16-alpine',
      job: 'test-images',
      package: '@formancy/data-host',
      variant: 'postgres:16-alpine',
      missing: [],
    })
    expect(result.suites.map((suite) => suite.package)).toEqual(['@formancy/data-host'])
    expect(result.servers.map((server) => [server.image, server.caller])).toEqual([['postgres:16-alpine', 'apps/host/src/test-databases.ts']])
  })

  // A shard's results are its half of the suite, under its own key, with
  // every file the suite resolves (0164): without that list, a file no
  // shard ran is a file the report never heard of.
  test('keep a shard’s suite under its key, with every file its suite shares out', () => {
    const root = workspace()
    put(root, 'apps/host/test-results/files.json', [{ file: join(root, 'apps/host/src/stale.test.tsx') }, { file: join(root, 'apps/host/src/page.test.tsx') }])
    const result = collect({ root, job: 'test', pkg: '@formancy/data-host', shard: '2/2', ...machine })
    expect(result).toMatchObject({
      key: 'test-app-host-2of2',
      package: '@formancy/data-host',
      shard: { index: 2, count: 2, suiteFiles: ['apps/host/src/page.test.tsx', 'apps/host/src/stale.test.tsx'] },
      missing: [],
    })
    expect(result.suites.map((suite) => suite.files.map((file) => file.file))).toEqual([['apps/host/src/page.test.tsx']])
    expect(collect({ root, job: 'test', pkg: '@formancy/data-host', ...machine })).not.toHaveProperty('shard')
  })

  // A shard's leg that listed nothing leaves the report nothing to hold its
  // shards' files to, which must not read as every file having run.
  test('list a shard whose leg wrote no list of its suite’s files, and refuse a shard outside the test job', () => {
    const root = workspace()
    const result = collect({ root, job: 'test', pkg: '@formancy/data-host', shard: '1/2', ...machine })
    expect(result.shard).toEqual({ index: 1, count: 2, suiteFiles: null })
    expect(result.missing).toEqual(["apps/host/test-results/files.json, every file the suite's shards share out"])
    expect(() => collect({ root, job: 'test-images', pkg: '@formancy/data-host', variant: 'postgres:17-alpine', shard: '1/2', ...machine })).toThrow(
      /--shard divides a package's suite in the test job, not --job test-images/,
    )
  })

  // A leg whose suite never started its image -- FORMANCY_IMAGES dropped on
  // the way, so every start ran the default -- would be the default's
  // results under the image's name.
  test('list an image leg whose suite started no server of its image', () => {
    const root = workspace()
    const result = collect({ root, job: 'test-images', pkg: '@formancy/data-host', variant: 'postgres:16-alpine', ...machine })
    expect(result.missing).toEqual(['a server of postgres:16-alpine, the image this leg runs on: its suite started only postgres:17-alpine'])
  })

  // Two writers make server records: data-fixtures and the getting-started
  // journey. If they ever disagree, this is where anybody finds out.
  test('refuse a malformed server record, naming its file', () => {
    const root = workspace()
    put(root, 'apps/host/test-results/servers/test-coverage-sqlserver-9-1.json', {
      engine: 'sqlserver',
      image: 'mcr.microsoft.com/mssql/server:2022-latest',
      version: 16,
    })
    expect(() => collect({ root, job: 'test', pkg: '@formancy/data-host', ...machine })).toThrow(
      /apps\/host\/test-results\/servers\/test-coverage-sqlserver-9-1\.json is not a server record: version is not a string/,
    )
  })

  // A crash the starter did not write, or wrote as a sentence, would leave
  // the report saying that every server was ready at its first start (0202).
  test('refuse a server record whose crash is missing or says no exit code and no moments', () => {
    const ended = { exitCode: 1, provoked: false, startedAt: at(1), finishedAt: at(2), lines: ['This program has encountered a fatal error'] }
    const collected = (crash) => {
      const root = workspace()
      const { crash: _, ...without } = record({ engine: 'sqlserver', image: 'mcr.microsoft.com/mssql/server:2025-latest', version: '17.0.5015.4' })
      put(root, 'apps/host/test-results/servers/test-coverage-sqlserver-9-1.json', crash === undefined ? without : { ...without, crash })
      return collect({ root, job: 'test', pkg: '@formancy/data-host', ...machine })
    }
    for (const crash of [undefined, 'exit code 1', { ...ended, exitCode: '1' }, { ...ended, finishedAt: 'later' }, { ...ended, provoked: undefined }]) {
      expect(() => collected(crash), JSON.stringify(crash)).toThrow(
        /test-coverage-sqlserver-9-1\.json is not a server record: crash is neither how a container ended nor null/,
      )
    }
    expect(collected(ended).servers.map((server) => server.crash)).toContainEqual(ended)
  })

  // data-core's compatibility floor is held to the level each SQL Server
  // fixture recorded (0068). A writer that left the field out -- the
  // journey's did, when data-fixtures' gained it -- or wrote it as text
  // would diverge from the other and nothing would say so.
  test('refuse a server record whose compatibility level is missing or not a whole number', () => {
    for (const compatibility of [undefined, '150', 150.5]) {
      const root = workspace()
      const { compatibility: _, ...without } = record({ engine: 'sqlserver', image: 'mcr.microsoft.com/mssql/server:2022-latest', version: '16.0.4295.3' })
      put(root, 'apps/host/test-results/servers/test-coverage-sqlserver-9-1.json', compatibility === undefined ? without : { ...without, compatibility })
      expect(() => collect({ root, job: 'test', pkg: '@formancy/data-host', ...machine }), String(compatibility)).toThrow(
        /test-coverage-sqlserver-9-1\.json is not a server record: compatibility is neither a whole number nor null/,
      )
    }
    const root = workspace()
    put(
      root,
      'apps/host/test-results/servers/test-coverage-sqlserver-9-1.json',
      record({ engine: 'sqlserver', image: 'mcr.microsoft.com/mssql/server:2022-latest', version: '16.0.4295.3', compatibility: 160 }),
    )
    expect(collect({ root, job: 'test', pkg: '@formancy/data-host', ...machine }).servers.map((server) => server.compatibility)).toContain(160)
  })
})

describe('the browser job’s results', () => {
  // A leg runs one browser, and its results are that browser's file of each
  // app's gate, under a key of its own; the gate's servers are the ones its
  // script started while it ran.
  test('keep each gate’s file of the leg’s browser, and the servers it started', () => {
    const root = workspace()
    const result = collect({ root, job: 'browser', variant: 'chromium', ...machine })
    expect(result).toMatchObject({ key: 'browser-chromium', variant: 'chromium', missing: [] })
    expect(result.browserGates.map((gate) => [gate.gate, gate.asked])).toEqual([['apps/host', 'chromium']])
    expect(result.servers.map((server) => [server.script, server.package, server.caller])).toEqual([
      ['test-browser', 'apps/host', 'apps/host/scripts/browser-test.mjs'],
    ])
  })

  // A leg whose gate wrote nothing for its browser -- FORMANCY_BROWSERS
  // dropped on the way, so the gate ran the machine's default -- would leave
  // the report reading another leg's browser as this one's, or nothing.
  test('list an app whose gate left no file for the leg’s browser', () => {
    const root = workspace()
    rmSync(join(root, 'apps/host/test-results/browser-chromium.json'))
    put(root, 'apps/host/test-results/browser-firefox.json', {
      gate: 'apps/host',
      asked: 'firefox',
      startedAt: at(30),
      finishedAt: at(40),
      browser: { name: 'firefox', version: '155.0' },
      checks: { ok: 1, failed: [] },
    })
    const result = collect({ root, job: 'browser', variant: 'chromium', ...machine })
    expect(result.browserGates).toEqual([])
    expect(result.missing).toEqual(['apps/host/test-results/browser-chromium.json'])
  })

  // A file whose gate launched another browser than its leg's is Firefox's
  // checks reported as Chromium's, held to Chromium's pin.
  test('list a file whose gate launched another browser than the leg’s', () => {
    const root = workspace()
    put(root, 'apps/host/test-results/browser-chromium.json', {
      gate: 'apps/host',
      asked: 'chromium',
      startedAt: at(30),
      finishedAt: at(40),
      browser: { name: 'firefox', version: '155.0' },
      checks: { ok: 1, failed: [] },
    })
    const result = collect({ root, job: 'browser', variant: 'chromium', ...machine })
    expect(result.browserGates).toEqual([])
    expect(result.missing).toEqual(['apps/host’s gate launched firefox in the chromium job: apps/host/test-results/browser-chromium.json'])
  })

  // A file a gate wrote for another browser -- one whose launch failed, so
  // no browser names itself in it -- under this leg's name would be read as
  // this leg's result, and the report would send the reader to the other
  // browser's leg for this one's failure; a file with no browser asked for
  // is no recorder's of this repository's.
  test('list a file whose gate asked for another browser than the leg’s', () => {
    const root = workspace()
    put(root, 'apps/host/test-results/browser-chromium.json', {
      gate: 'apps/host',
      asked: 'firefox',
      startedAt: at(30),
      finishedAt: at(40),
      browser: null,
      error: 'could not launch Firefox',
      checks: { ok: 0, failed: [] },
    })
    expect(collect({ root, job: 'browser', variant: 'chromium', ...machine })).toMatchObject({
      browserGates: [],
      missing: ['apps/host’s gate asked for firefox in the chromium job: apps/host/test-results/browser-chromium.json'],
    })
    put(root, 'apps/host/test-results/browser-chromium.json', {
      gate: 'apps/host',
      startedAt: at(30),
      finishedAt: at(40),
      browser: { name: 'chromium', version: '153.0.8010.12' },
      checks: { ok: 1, failed: [] },
    })
    expect(collect({ root, job: 'browser', variant: 'chromium', ...machine })).toMatchObject({
      browserGates: [],
      missing: ['apps/host’s gate asked for no browser in the chromium job: apps/host/test-results/browser-chromium.json'],
    })
  })

  // Without its browser a leg's key would be every leg's, and the legs'
  // uploads would overwrite one another; a browser the gates do not run in
  // is a leg no pin holds.
  test('refuse --job browser without a browser the gates run in', () => {
    expect(() => collect({ root: workspace(), job: 'browser', ...machine })).toThrow(
      '--job browser needs --variant <browser>, the browser its leg ran: one of chromium, firefox, webkit',
    )
    expect(() => collect({ root: workspace(), job: 'browser', variant: 'opera', ...machine })).toThrow(
      '--job browser --variant opera: opera is no browser the gates run in (chromium, firefox, webkit)',
    )
  })
})

describe('the getting-started job’s results', () => {
  // The journey records each composed database it talked to; a run in which
  // it recorded none -- the call removed, or the journey ending before it --
  // would leave the report silent on what the guide ran, with the job green.
  test('keep each composed database’s record, and name every connection of the journey without one', () => {
    const root = workspace()
    put(root, 'scripts/getting-started/journey.json', { forms: [{ connection: 'pg' }, { connection: 'ms' }] })
    put(root, 'deploy/connections.json', [
      { id: 'pg', kind: 'postgres' },
      { id: 'ms', kind: 'sqlserver' },
    ])
    expect(collect({ root, job: 'getting-started', variant: 'runner', ...machine }).missing).toEqual([
      'a record of the composed postgres database behind the journey’s connection pg, which scripts/getting-started.mjs writes after the journey',
      'a record of the composed sqlserver database behind the journey’s connection ms, which scripts/getting-started.mjs writes after the journey',
    ])
    put(
      root,
      'test-results/servers/getting-started-postgres-7-1.json',
      record({ script: 'getting-started', caller: 'scripts/getting-started.mjs', at: at(45) }),
    )
    const result = collect({ root, job: 'getting-started', variant: 'runner', ...machine })
    expect(result.servers.map((server) => [server.engine, server.script])).toEqual([['postgres', 'getting-started']])
    expect(result.missing).toEqual([
      'a record of the composed sqlserver database behind the journey’s connection ms, which scripts/getting-started.mjs writes after the journey',
    ])
  })
})

describe('local results', () => {
  // On one machine every file is whatever the last run left. A gate's file
  // from yesterday read as today's would report a browser nobody launched.
  test('refuse a file that started before --since, and say so', () => {
    const root = workspace()
    const result = collect({ root, local: true, since: at(10), ...machine, env: {} })
    expect(result.browserGates.map((gate) => gate.gate)).toEqual(['apps/host'])
    expect(result.suites.map((suite) => suite.path)).toEqual([])
    expect(result.missing).toEqual(expect.arrayContaining([`stale: apps/host/test-results/vitest.json started ${at(0)}, before --since`]))
    const later = collect({ root, local: true, since: at(35), ...machine, env: {} })
    expect(later.browserGates).toEqual([])
    expect(later.missing).toEqual(expect.arrayContaining([`stale: apps/host/test-results/browser-chromium.json started ${at(30)}, before --since`]))
  })

  // A machine runs Chromium alone unless FORMANCY_BROWSERS names more; a
  // local report of every browser must not pass on Chromium's file alone,
  // or the variable is a skip.
  test('expect every browser the gates run in, for every app', () => {
    const result = collect({ root: workspace(), local: true, since: at(10), browsers: ['chromium', 'firefox'], ...machine, env: {} })
    expect(result.browserGates.map((gate) => gate.asked)).toEqual(['chromium'])
    expect(result.missing).toEqual(expect.arrayContaining(['apps/host/test-results/browser-firefox.json']))
  })

  // A fresh vitest.json beside yesterday's turbo summary and coverage would
  // print yesterday's wall time and coverage as this run's: every file a
  // suite's row is built from is held to --since, not only the first.
  test('refuse a turbo summary or a coverage summary from before --since, and say so', () => {
    const root = workspace()
    const yesterday = T0 - 86_400_000
    put(root, '.turbo/runs/one.json', {
      execution: { startTime: yesterday },
      tasks: [{ taskId: '@formancy/data-host#test:coverage', execution: { startTime: yesterday, endTime: yesterday + 600_000 }, cache: { status: 'MISS' } }],
    })
    utimesSync(join(root, 'apps/host/coverage/coverage-summary.json'), new Date(yesterday), new Date(yesterday))
    const result = collect({ root, local: true, since: at(-1), ...machine, env: {} })
    expect(result.suites.map((suite) => [suite.path, suite.task, suite.coverage])).toEqual([['apps/host', null, null]])
    expect(result.missing).toEqual(
      expect.arrayContaining([
        `stale: turbo's run summary for @formancy/data-host#test:coverage started ${new Date(yesterday).toISOString()}, before --since`,
        `stale: apps/host/coverage/coverage-summary.json written ${new Date(yesterday).toISOString()}, before --since`,
      ]),
    )
  })

  // A local run tests whatever the tree holds, committed or not; naming
  // HEAD alone would name code that did not run.
  test('record whether the tree had uncommitted changes', () => {
    const root = workspace()
    const git = (status) => (args) => (args[0] === 'status' ? status : 'abc123\n')
    expect(collect({ root, local: true, since: at(-1), ...machine, env: {}, git: git(' M README.md\n') })).toMatchObject({ commit: 'abc123', dirty: true })
    expect(collect({ root, local: true, since: at(-1), ...machine, env: {}, git: git('') })).toMatchObject({ commit: 'abc123', dirty: false })
  })

  // Without a time, local mode would have no way to tell a stale file from a fresh one.
  test('need --since', () => {
    expect(() => collect({ root: workspace(), local: true, ...machine })).toThrow(/needs --since/)
  })
})

describe('the command line', () => {
  // `--out` names where the results go. Joined to the checkout rather than
  // resolved against it, an absolute directory became a directory of that
  // name inside the checkout -- a stray tree no ignore rule covers -- and the
  // line it printed named release-results/ whatever --out said. Run as the
  // jobs run it, on this checkout; the install gate's job reads only files a
  // run may or may not have left, so it writes either way.
  test('writes into an absolute --out, and names the file it wrote', () => {
    const repo = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
    const out = mkdtempSync(join(tmpdir(), 'formancy-data-collect-out-'))
    roots.push(out)
    // A step's outputs are the workflow's; this run is not a step of one.
    const { GITHUB_OUTPUT: _, ...env } = process.env
    const printed = execFileSync(process.execPath, [join(repo, 'scripts', 'release-report', 'collect.mjs'), '--job', 'install', '--out', out], {
      cwd: repo,
      encoding: 'utf8',
      env,
    })
    expect(existsSync(join(out, 'install.json'))).toBe(true)
    expect(existsSync(join(repo, out))).toBe(false)
    expect(printed.startsWith(`${relative(repo, join(out, 'install.json')).replaceAll('\\', '/')}: `)).toBe(true)
  })
})
