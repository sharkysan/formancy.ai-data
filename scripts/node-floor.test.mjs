import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import YAML from 'yaml'
import { admitted, deployRefusing, floorRefusals, productionClosure, satisfies, stageNodes } from './node-floor.mjs'
import { setupNodeVersions } from './release-report/tested-on.mjs'
import { readWorkflow, suiteJobs } from './release-report/workflows.mjs'

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

const DOCKERFILES = ['packages/data-server/Dockerfile', 'deploy/demo/Dockerfile', 'deploy/web/Dockerfile', 'deploy/cloudflare/Dockerfile']

/** Every way a Dockerfile's `text` starts pnpm, on the Node `major` its first stage names: corepack, or npm installing it at a version, with the flags it gives. */
function pnpmStarts(text, major, where) {
  return text.split('\n').flatMap((line) => {
    if (/^\s*#/u.test(line)) return []
    if (/\bcorepack enable\b/u.test(line)) return [{ where, major, by: 'corepack' }]
    const installed = /\bnpm install (?:--global|-g)((?:\s+--[\w-]+)*)\s+pnpm@(\S+)/u.exec(line)
    return installed === null ? [] : [{ where, major, by: 'npm', flags: installed[1].trim().split(/\s+/u).filter(Boolean), version: installed[2] }]
  })
}

describe('the Node versions this repository names (0148)', () => {
  // The workspace's floor said 22.12.0 while Angular 22 and jsdom's selector
  // engine asked for 22.22, and undici 8.12 stopped the suites on 22.14; and
  // a floor of `>=22.22.3` still admits Node 23, 24.0 and 25, which those
  // refuse. Every release the floor admits is one a contributor may install
  // on (watched failing with the floor `>=22.22.3`: 57 packages refusing
  // 23.0.0, 29 refusing 24.0.0 and 15 refusing 25.0.0; and with `>=22.12.0`).
  test("the workspace's floor admits only Nodes every package the lockfile installs accepts", () => {
    expect(floorRefusals(JSON.parse(read('package.json')).engines.node, read('pnpm-lock.yaml'))).toEqual([])
  })

  // The image runs what a production deploy of the server installs, on the
  // Node its last stage names; a dependency that moves its floor past that
  // Node is caught here, not in a container that will not start (watched
  // failing with the runtime stage built FROM node:20-alpine: tedious and
  // the @azure packages named).
  test("the server image's runtime Node is one every package it deploys accepts", () => {
    const runtime = stageNodes(read('packages/data-server/Dockerfile')).at(-1).node
    expect(deployRefusing(runtime, read('pnpm-lock.yaml'), 'packages/data-server')).toEqual([])
  })

  // Every image ran `node:22.12-alpine`, a tag nothing moved, through ten
  // security releases of Node 22, and built with tools that ask for 22.22.
  // One exact release at its index's digest, in every Node stage of every
  // image, is the base CI built and a bump of one string; inside the
  // workspace's floor, so the build stages' tools accept it (0188). The jobs
  // whose results are a package's suite run the image's major, so the
  // server's suites run on the line it ships on; every other job asks for a
  // major the floor admits, as a bare major or as the lowest release of one
  // (0190, 0204), and which of the two files it reads it from is the next
  // describe's. A newer release than the
  // pin is not seen here: that needs the network (watched failing with the
  // images on Node 26 and the test job's legs on 22; with test-images' legs
  // alone on 22; and with the verify job on Node 23).
  test("every image builds and runs on one exact Node at its digest, inside the floor, of the major the suites' jobs run", () => {
    const bases = DOCKERFILES.flatMap((path) => [...read(path).matchAll(/^FROM\s+(?:--\S+\s+)*(node:\S+)/gimu)].map((match) => match[1]))
    expect(bases.length).toBeGreaterThanOrEqual(DOCKERFILES.length)
    expect(new Set(bases).size, 'every Node stage builds on one image').toBe(1)
    const pinned = /^node:(\d+)\.\d+\.\d+-alpine\d+\.\d+@sha256:[0-9a-f]{64}$/u.exec(bases[0])
    expect(pinned, `${bases[0]} is not an exact Node on an exact Alpine at its digest`).not.toBeNull()

    const floor = JSON.parse(read('package.json')).engines.node
    const node = stageNodes(`FROM ${bases[0]}`)[0].node
    expect(satisfies(node, floor), `Node ${node} is outside the workspace's floor`).toBe(true)

    const suites = suiteJobs(readWorkflow())
    expect(suites, "no job of the gates keeps a package's suite").not.toEqual([])
    const majorOf = (version) => /^(?:\^(\d+)\.\d+\.\d+|(\d+))$/u.exec(version)?.slice(1).find(Boolean)
    const steps = setupNodeVersions()
    const suiteSteps = steps.filter((step) => step.workflow === 'gates.yml' && suites.includes(step.job))
    expect(suiteSteps.map((step) => step.job).sort(), "a job that runs a package's suite names no Node of its own").toEqual([...suites].sort())
    expect(new Set(suiteSteps.map((step) => majorOf(step.version))), "the suites' jobs run another major than the images").toEqual(new Set([pinned[1]]))
    const majors = admitted(floor, Math.max(...steps.map((step) => Number(majorOf(step.version))).filter(Number.isFinite), 0)).map(
      (release) => release.split('.')[0],
    )
    expect(steps.filter((step) => !majors.includes(majorOf(step.version)))).toEqual([])
  })

  // Node 25 and later bundle no corepack, so `corepack enable` on the
  // images' Node 26 stops the build before any install; there pnpm comes
  // from npm, at the version the root's packageManager pins, which corepack
  // read for itself (0190). Its own install script puts its native binary
  // where `pnpm` is: with `--ignore-scripts` that is a placeholder with no
  // shebang, which a shell runs and turbo, spawning it directly, cannot
  // ("Exec format error"). A workflow's jobs are the next describe's
  // (watched failing with the images on Node 26 and corepack left in their
  // build stages; and with pnpm@12.4.1 in the server image).
  test('an image starts pnpm by the corepack its Node bundles, or by npm at the version the root pins', () => {
    const pin = /^pnpm@(\d+\.\d+\.\d+)$/u.exec(JSON.parse(read('package.json')).packageManager)
    expect(pin, 'the root package.json pins no exact pnpm').not.toBeNull()

    const images = DOCKERFILES.flatMap((path) => {
      const text = read(path)
      return pnpmStarts(text, Number.parseInt(/^FROM\s+(?:--\S+\s+)*node:(\d+)/imu.exec(text)?.[1] ?? '', 10), path)
    })
    expect(images.length, 'no image starts pnpm').toBeGreaterThan(0)
    expect(
      images.flatMap((start) => {
        if (start.by === 'npm')
          return [
            ...(start.version === pin[1] ? [] : [`${start.where}: pnpm@${start.version}, where the root pins ${pin[1]}`]),
            ...(start.flags.includes('--ignore-scripts') ? [`${start.where}: --ignore-scripts leaves pnpm a placeholder only a shell runs`] : []),
          ]
        return start.major < 25
          ? []
          : [`${start.where}: corepack on Node ${Number.isNaN(start.major) ? 'it names no version of' : start.major}, which bundles none`]
      }),
    ).toEqual([])
  })
})

describe('the Node each job runs (0200)', () => {
  const jobs = readdirSync(new URL('../.github/workflows/', import.meta.url))
    .filter((name) => /\.ya?ml$/u.test(name))
    .sort()
    .flatMap((file) =>
      Object.entries(YAML.parse(read(`.github/workflows/${file}`))?.jobs ?? {}).map(([id, job]) => ({ name: `${file} ${id}`, steps: job?.steps ?? [] })),
    )
  const commands = (job) => job.steps.map((step) => String(step?.run ?? ''))
  const running = (pattern) => jobs.filter((job) => commands(job).some((run) => pattern.test(run)))
  const major = (path) => /^\^?(\d+)/u.exec(read(path))?.[1]

  // A job left on a Node its tools no longer run on fails for that and says
  // something else, and a floor nothing runs on is a promise nothing holds.
  // A job without a setup step runs whatever Node the runner's image has
  // that week, as the release's `tag` job did, so it is the jobs with a
  // command of Node's, npm's or pnpm's that are asked, not the steps.
  test("is .github/node-version's, and in the install gate the lowest major the floor admits", () => {
    const floor = JSON.parse(read('package.json')).engines.node
    expect(major('.node-version')).toBe(admitted(floor, Number(major('.github/node-version')))[0].split('.')[0])
    expect(Number(major('.github/node-version'))).toBeGreaterThan(Number(major('.node-version')))
    const found = running(/(?:^|[\s;&|(`])(?:node|npm|npx|pnpm)(?:\s|$)/mu)
    expect(found.map((job) => job.name)).toEqual(expect.arrayContaining(['gates.yml verify', 'gates.yml install', 'release.yml tag', 'release.yml publish']))
    const files = (job) =>
      job.steps.filter((step) => String(step?.uses ?? '').startsWith('actions/setup-node')).map((step) => step.with?.['node-version-file'] ?? step.with)
    expect(Object.fromEntries(found.map((job) => [job.name, files(job)]))).toEqual(
      Object.fromEntries(found.map((job) => [job.name, [job.name === 'gates.yml install' ? '.node-version' : '.github/node-version']])),
    )
  })

  // A bare major is whatever 26 the runner's image has cached, and it had
  // 26.15.0 a week after 26.15.1 mended the critical flaw in JSON.parse
  // (CVE-2026-143945): every job ran it, and the next release's would have
  // (0204). The next flaw's release is written here and in the file.
  test('is no release with a known critical flaw, and a later one of its major by itself', () => {
    const asked = /^\^(\d+)\.(\d+)\.(\d+)$/u.exec(read('.github/node-version').trim())
    expect(asked, 'the file names a lowest release, as ^26.15.1').not.toBeNull()
    const [major, minor, patch] = asked.slice(1).map(Number)
    expect(major * 1e6 + minor * 1e3 + patch).toBeGreaterThanOrEqual(26_015_001)
  })

  // Node 25 and later ship no corepack. A job that took the newest pnpm in
  // its place would install with one the lockfile was not written by, and
  // one that kept pnpm's install script from running would leave turbo a
  // placeholder it cannot start (0190). npm 12 runs no install script it is
  // not told to, so the line names pnpm's.
  test('has pnpm from npm, at the version the root pins, before any command of its own', () => {
    const install = `npm install --global --allow-scripts=pnpm "$(node -p "require('./package.json').packageManager")"`
    const using = running(/(?:^|[\s;&|(`])pnpm\s/mu)
    expect(using.map((job) => job.name)).toEqual(expect.arrayContaining(['gates.yml verify', 'gates.yml install']))
    for (const job of using) {
      const all = commands(job)
      const first = all.findIndex((run) => /(?:^|[\s;&|(`])(?:pnpm|corepack)\s/mu.test(run))
      expect(all.slice(0, first), job.name).toContain(install)
    }
  })
})

describe('satisfies', () => {
  // The forms the lockfile's engines fields use. A reader that took `^22.22.3`
  // for `>=22.22.3` would let a floor of 23 pass a package that refuses it
  // (watched failing with the caret read as >=: 23.0.0 accepted).
  test('reads alternatives, carets and their ceilings', () => {
    const range = '^22.22.3 || ^24.15.0 || >=26.0.0'
    expect(satisfies('22.22.2', range)).toBe(false)
    expect(satisfies('22.22.3', range)).toBe(true)
    expect(satisfies('23.0.0', range)).toBe(false)
    expect(satisfies('24.15.0', range)).toBe(true)
    expect(satisfies('26.1.0', range)).toBe(true)
  })

  // A bare major is that major's every release, and a space after an
  // operator is still the operator's (watched failing with a bare major read
  // as its .0.0 alone: 20.5.0 refused by `18 || 20 || >=22`).
  test('reads bare majors, x-ranges and spaced operators', () => {
    expect(satisfies('20.5.0', '18 || 20 || >=22')).toBe(true)
    expect(satisfies('21.0.0', '18 || 20 || >=22')).toBe(false)
    expect(satisfies('22.12.0', '>= 10')).toBe(true)
    expect(satisfies('22.12.0', '6.* || 8.* || >= 10.*')).toBe(true)
    expect(satisfies('7.0.0', '6.* || 8.* || >= 10.*')).toBe(false)
    expect(satisfies('14.17.0', '>=16 || 14 >=14.17')).toBe(true)
    expect(satisfies('14.16.0', '>=16 || 14 >=14.17')).toBe(false)
  })

  // `>1.2` is past every 1.2.x and `<=1.2` takes them all, as npm reads them.
  test('reads a part left out as every release it names', () => {
    expect(satisfies('1.2.9', '>1.2')).toBe(false)
    expect(satisfies('1.3.0', '>1.2')).toBe(true)
    expect(satisfies('1.2.9', '<=1.2')).toBe(true)
    expect(satisfies('1.3.0', '<=1.2')).toBe(false)
    expect(satisfies('0.2.5', '^0.2.3')).toBe(true)
    expect(satisfies('0.3.0', '^0.2.3')).toBe(false)
  })

  // A range it cannot read would otherwise be a package it passes unread.
  // npm keeps a release out of a pre-release's range, which a reader that
  // dropped the tag would not (watched failing with the tag dropped:
  // `22.22.3-rc.1` read as 22.22.3).
  test('throws on a range it cannot read, a pre-release among them', () => {
    expect(() => satisfies('22.12.0', 'latest')).toThrow(/not a version/u)
    expect(() => satisfies('22.22.3', '22.22.3-rc.1')).toThrow(/not a version/u)
  })
})

describe('admitted', () => {
  // What the floor promises a contributor is every major it admits, from
  // its first: a check of its lowest release alone passed `>=22.22.3`
  // while Node 24.0 was refused (watched failing with the lowest release
  // alone: [22.22.3]).
  test('takes the lowest release of each major the floor admits', () => {
    expect(admitted('^22.22.3 || ^24.15.0 || >=26.0.0', 27)).toEqual(['22.22.3', '24.15.0', '26.0.0', '27.0.0'])
    expect(admitted('>=22.22.3', 24)).toEqual(['22.22.3', '23.0.0', '24.0.0'])
  })

  // Any other form's lowest releases would be a guess.
  test('throws on a floor that is not carets and lower bounds', () => {
    expect(() => admitted('~22.22.3', 27)).toThrow(/not a floor/u)
    expect(() => admitted('22.x', 27)).toThrow(/not a floor/u)
    expect(() => admitted('^0.2.3', 27)).toThrow(/not a floor/u)
  })
})

describe('stageNodes', () => {
  // `node:22.12-alpine` floats over every 22.12 release; the oldest is the
  // one to hold. A stage built FROM another's name runs that one's Node, and
  // a flag before the image is not the image (watched failing with an
  // earlier stage's name left unread: "build names no Node").
  test("reads each stage's Node, through a flag and an earlier stage's name", () => {
    const dockerfile =
      'FROM --platform=linux/amd64 node:22.12-alpine AS build\nRUN x\nFROM build AS test\nFROM --platform=$BUILDPLATFORM node:20-alpine AS runtime\n'
    expect(stageNodes(dockerfile).map((stage) => stage.node)).toEqual(['22.12.0', '22.12.0', '20.0.0'])
    expect(stageNodes(`FROM node:24.15-alpine@sha256:${'a'.repeat(64)}\n`)[0].node).toBe('24.15.0')
  })

  // A runtime on an image it cannot read passed before as the build
  // stage's Node: tedious asks for 22 and would have run on distroless's 20
  // unread (watched failing with an unreadable stage skipped).
  test('throws on a stage built FROM an image that names no Node it can read', () => {
    expect(() => stageNodes('FROM node:22.12-alpine AS build\nFROM gcr.io/distroless/nodejs20-debian12\n')).toThrow(/names no Node/u)
    expect(() => stageNodes('ARG NODE=22.12\nFROM node:${NODE}-alpine\n')).toThrow(/names no Node/u)
    expect(() => stageNodes('FROM node:lts-alpine\n')).toThrow(/names no Node/u)
  })
})

describe('productionClosure', () => {
  const lock = `lockfileVersion: '9.0'
importers:
  packages/server:
    dependencies:
      fastify:
        specifier: ^5.0.0
        version: 5.0.0
      '@x/core':
        specifier: workspace:*
        version: link:../core
    devDependencies:
      vitest:
        specifier: ^5.0.0
        version: 5.0.0
  packages/core:
    dependencies:
      ajv:
        specifier: ^8.0.0
        version: 8.0.0(fast-uri@3.1.9)
      wide-cjs:
        specifier: npm:wide@4.2.3
        version: wide@4.2.3
packages:
  fastify@5.0.0:
    engines: {node: '>=20'}
  vitest@5.0.0:
    engines: {node: '>=24'}
  ajv@8.0.0:
    engines: {node: '>=26'}
  fast-uri@3.1.9: {}
  wide@4.2.3:
    engines: {node: '>=28'}
snapshots:
  fastify@5.0.0: {}
  vitest@5.0.0: {}
  ajv@8.0.0(fast-uri@3.1.9):
    dependencies:
      fast-uri: 3.1.9
  fast-uri@3.1.9: {}
  wide@4.2.3: {}
`

  // What the image holds is what a production deploy installs: a
  // devDependency is not in it, and a workspace project it links is, with
  // that project's own dependencies, an alias read as the package it stands
  // for (watched failing with devDependencies followed: vitest named; with
  // links skipped: ajv missing; and with an alias read as a version: no
  // snapshot of wide-cjs@wide@4.2.3).
  test('follows dependencies, workspace links and aliases, never a devDependency', () => {
    expect([...productionClosure(lock, 'packages/server').installed].sort()).toEqual([
      'ajv@8.0.0(fast-uri@3.1.9)',
      'fast-uri@3.1.9',
      'fastify@5.0.0',
      'wide@4.2.3',
    ])
    expect(deployRefusing('22.12.0', lock, 'packages/server')).toEqual([
      { name: 'wide@4.2.3', range: '>=28' },
      { name: 'ajv@8.0.0', range: '>=26' },
    ])
  })

  // An entry the lockfile does not hold would have been a subtree left out
  // and passed unread (watched failing with a missing snapshot read as one
  // with no dependencies).
  test('throws on a dependency the lockfile holds no snapshot of', () => {
    expect(() => productionClosure(lock.replace('  fast-uri@3.1.9: {}\n  wide@4.2.3: {}\n', '  wide@4.2.3: {}\n'), 'packages/server')).toThrow(
      /no snapshot of fast-uri@3.1.9/u,
    )
  })
})
