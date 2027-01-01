import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'
import { namedPackages } from './collect.mjs'
import { BUILT_INPUTS, workspace } from './tested-on.mjs'
import { collectStep, expectedKeys, gateJobs, imageMatrix, readWorkflow, suiteJobs, testMatrix } from './workflows.mjs'

/**
 * The shape of the three workflows a release depends on (0035), parsed with
 * `yaml`: CI and the release run one gates workflow; the release decides once
 * whether it publishes; every check on what it would publish runs in a job
 * that holds `contents: read` and no secret, and pins what it checked, and
 * none in the one that runs cdxgen, whose dependencies nothing locks; and
 * everything permanent is in four jobs behind one condition, which sign, push,
 * publish and attach only what was pinned, in the order that leaves npm, which
 * nothing can undo, in a job of its own and as late as it can be (0230). This
 * holds the shape, not the behaviour: a rehearsal exercises everything before
 * those four, and no release had run them as four by 26 December 2026.
 */
const gates = readWorkflow(undefined, '.github/workflows/gates.yml')
const ci = readWorkflow(undefined, '.github/workflows/ci.yml')
const release = readWorkflow(undefined, '.github/workflows/release.yml')

const PUBLISHING = "${{ github.event_name == 'push' && startsWith(github.ref, 'refs/tags/v') }}"
const ONLY_WHEN_PUBLISHING = "needs.tag.outputs.publishing == 'true'"

/** Every step of every job of a workflow, with its job's id. */
const steps = (workflow) => Object.entries(workflow.jobs).flatMap(([job, definition]) => (definition.steps ?? []).map((step) => ({ job, step })))

/** Every string a step hands to the runner: its run, each `with` and each `env` value. */
const handed = (step) => [step.run, ...Object.values(step.with ?? {}), ...Object.values(step.env ?? {})].filter((value) => typeof value === 'string')

const repo = join(dirname(fileURLToPath(import.meta.url)), '..', '..')

/** What a module imports by name, statically or with a literal `import()`, outside the files of the repository: `node:` built-ins and packages. */
function foreignImports(file, seen = new Set()) {
  if (seen.has(file)) return []
  seen.add(file)
  const text = readFileSync(file, 'utf8')
  const specifiers = [
    ...text.matchAll(/^\s*(?:import|export)\s[^'"]*?from\s+['"]([^'"]+)['"]|^\s*import\s+['"]([^'"]+)['"]|\bimport\(\s*['"]([^'"]+)['"]\s*\)/gm),
  ].map((match) => match[1] ?? match[2] ?? match[3])
  return specifiers.flatMap((specifier) =>
    specifier.startsWith('.')
      ? foreignImports(resolve(dirname(file), specifier), seen)
      : specifier.startsWith('node:')
        ? []
        : [`${file.slice(repo.length + 1).replaceAll('\\', '/')} imports ${specifier}`],
  )
}

/**
 * Whether a step installs the workspace: pnpm's install, or npm's in the
 * checkout. The SBOM's npm install is of the tarballs, in a directory of
 * its own under RUNNER_TEMP that the step changes into first, and installs
 * nothing a script of the checkout resolves.
 */
function installsWorkspace(step) {
  const lines = String(step.run ?? '')
    .split('\n')
    .map((line) => line.trim())
  const away = lines.findIndex((line) => /^cd "\$\{RUNNER_TEMP\}\//.test(line))
  return lines.some((line, at) => /\bpnpm (?:install|i|add)\b|\bnpm ci\b/.test(line) || (/\bnpm install\b/.test(line) && (away === -1 || at < away)))
}

/** How the release installs its tarballs: as a consumer's npm does, with no lifecycle script run and the peers left to the host. */
const AS_A_CONSUMER = '--ignore-scripts --legacy-peer-deps --no-audit --no-fund "${GITHUB_WORKSPACE}"/release-tarballs/*.tgz'

/** The lines of a job's step that say something, trimmed, one continued over several as one. */
const commands = (job, id) =>
  String(job.steps.find((step) => step.id === id).run)
    .replaceAll(/\\\n\s*/g, '')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '')

describe('the jobs that install nothing', () => {
  // The container and getting-started gates, and the release's jobs after the
  // gates, run with Node and the workspace not installed: a script of theirs
  // that imported a package would fail there and nowhere else -- in the
  // release, at the first rehearsal or tag. Every
  // script such a job runs, and everything it imports from the repository,
  // imports only Node's built-ins.
  test('run scripts that import nothing but Node’s built-ins', () => {
    const scripts = []
    for (const workflow of [gates, release]) {
      for (const [id, job] of Object.entries(workflow.jobs)) {
        if (job.steps === undefined || job.steps.some(installsWorkspace)) continue
        for (const step of job.steps) for (const [, script] of String(step.run ?? '').matchAll(/\bnode (scripts\/\S+\.mjs)/g)) scripts.push({ id, script })
      }
    }
    expect(scripts.map(({ id, script }) => `${id}: ${script}`)).toEqual(
      expect.arrayContaining([
        'check: scripts/release-report/verify-publish.mjs',
        'check-sbom: scripts/release-report/verify-publish.mjs',
        'npm-identity: scripts/release-report/trust.mjs',
        'sign: scripts/release-report/verify-publish.mjs',
        'image: scripts/release-report/verify-publish.mjs',
        'publish: scripts/release-report/publish.mjs',
        'github-release: scripts/release-report/verify-publish.mjs',
        'container: scripts/release-report/collect.mjs',
        'getting-started: scripts/getting-started.mjs',
      ]),
    )
    expect(scripts.flatMap(({ script }) => foreignImports(join(repo, script)))).toEqual([])
  })

  // A step is read as installing the workspace by pnpm, or by npm in the
  // checkout; the SBOM's npm install, after its step changes into a
  // directory under RUNNER_TEMP, is not, so the check-sbom job's scripts are
  // held to Node's built-ins and not excused.
  test('are told by which steps install the workspace', () => {
    expect(installsWorkspace({ run: 'pnpm install --frozen-lockfile' })).toBe(true)
    expect(installsWorkspace({ run: 'npm ci' })).toBe(true)
    expect(installsWorkspace({ run: 'npm install' })).toBe(true)
    expect(installsWorkspace({ run: 'npm install --ignore-scripts x.tgz\ncd "${RUNNER_TEMP}/sbom"' })).toBe(true)
    expect(installsWorkspace({ run: 'cd "${RUNNER_TEMP}/sbom"\nnpm install --ignore-scripts x.tgz' })).toBe(false)
    expect(installsWorkspace({ run: 'node scripts/release-report/verify-publish.mjs' })).toBe(false)
  })
})

describe('ci.yml', () => {
  // CI and the release must run the same gates; two copies of them drift.
  // A secret is handed over by name: `secrets: inherit` would give the gates
  // every secret the repository holds.
  test('is one job that runs gates.yml with the coverage token and nothing else', () => {
    expect(Object.keys(ci.jobs)).toEqual(['gates'])
    expect(ci.jobs.gates.uses).toBe('./.github/workflows/gates.yml')
    expect(ci.jobs.gates.secrets).toEqual({ CODECOV_TOKEN: '${{ secrets.CODECOV_TOKEN }}' })
  })
})

describe('release.yml', () => {
  // A job added beside these would run with whatever it is given, outside
  // the order this file is about.
  test('has exactly these jobs, on a version tag and on a dispatch', () => {
    expect(Object.keys(release.jobs)).toEqual([
      'tag',
      'npm-token',
      'npm-identity',
      'gates',
      'check',
      'sbom',
      'check-sbom',
      'sign',
      'image',
      'publish',
      'github-release',
    ])
    expect(release.on.push.tags).toEqual(['v*'])
    expect(Object.keys(release.on)).toEqual(['push', 'workflow_dispatch'])
    expect(release.permissions).toEqual({ contents: 'read' })
  })

  // The condition written twice is two conditions, one day different; a
  // dispatch must never satisfy it, and a missing output must not either.
  test('decides once, in the tag job, whether this run publishes', () => {
    const mode = release.jobs.tag.steps.find((step) => step.id === 'mode')
    expect(mode.env.PUBLISHING).toBe(PUBLISHING)
    expect(mode.run).toContain('publishing=$PUBLISHING')
    expect(Object.keys(release.jobs.tag.outputs).sort()).toEqual(['publishing', 'release', 'version'])
    expect(JSON.stringify(release).split('startsWith(github.ref').length - 1).toBe(1)
  })

  // A tag may be pushed on any commit, one no pull request had among them
  // (0226). Every other job needs this one. Watched failing with the step
  // taken out.
  test('releases only a commit main has', () => {
    const asked = release.jobs.tag.steps.filter((step) => step.if === "steps.mode.outputs.publishing == 'true'" && /compare\/main\.\.\./.test(step.run ?? ''))
    expect(asked.map((step) => /exit 1/.test(step.run))).toEqual([true])
    expect(asked[0].env.COMMIT).toBe('${{ github.sha }}')
  })

  // The token is checked beside the gates, and read by no job but the two
  // that run only on a tag's push.
  test('reads NPM_TOKEN only in the npm-token and publish jobs, each behind the one condition', () => {
    expect(release.jobs['npm-token'].if).toBe(ONLY_WHEN_PUBLISHING)
    expect(release.jobs.publish.if).toBe(ONLY_WHEN_PUBLISHING)
    const reading = Object.entries(release.jobs)
      .filter(([, job]) => JSON.stringify(job).includes('secrets.NPM_TOKEN'))
      .map(([id]) => id)
    expect(reading).toEqual(['npm-token', 'publish'])
  })

  // An identity lets a step sign or publish, and a right to write lets it
  // change the repository or the registry. A job that holds more than it needs
  // hands both to every action it runs. The jobs a rehearsal runs hold none.
  test('gives each job the permission it needs and no other, and none before the condition', () => {
    const MORE = {
      'npm-identity': { contents: 'read', 'id-token': 'write' },
      sign: { contents: 'read', 'id-token': 'write' },
      image: { contents: 'read', 'id-token': 'write', packages: 'write' },
      publish: { contents: 'read', 'id-token': 'write' },
      'github-release': { contents: 'write' },
    }
    for (const [id, job] of Object.entries(release.jobs)) {
      if (id === 'gates') continue
      expect(job.permissions ?? { contents: 'read' }, id).toEqual(MORE[id] ?? { contents: 'read' })
      if (id in MORE) expect(job.if, id).toBe(ONLY_WHEN_PUBLISHING)
    }
    for (const id of ['check', 'sbom', 'check-sbom']) expect(release.jobs[id].permissions, id).toEqual({ contents: 'read' })
  })

  // npm trusts this workflow in the `npm` environment, so any step of a job
  // that names it and may have an identity can publish, whatever that step is
  // for (0230). The action that installs cosign, those that build the image and
  // the one that makes the GitHub release were such steps. Watched failing with
  // cosign installed in `publish`.
  test('runs nothing but GitHub’s own actions and one script where npm takes the identity', () => {
    const named = Object.entries(release.jobs).filter(([, job]) => job.environment === 'npm' && job.permissions?.['id-token'] === 'write')
    expect(named.map(([id]) => id)).toEqual(['npm-identity', 'publish'])
    const used = named.flatMap(([id, job]) => job.steps.filter((step) => step.uses !== undefined).map((step) => `${id}: ${step.uses.split('@')[0]}`))
    expect(used.filter((entry) => !/: actions\/(?:checkout|setup-node|download-artifact)$/.test(entry))).toEqual([])
    expect(named.map(([id, job]) => [id, job.steps.filter((step) => step.run !== undefined).map((step) => step.run)])).toEqual([
      ['npm-identity', ['node scripts/release-report/trust.mjs --token-stands-in']],
      ['publish', ['node scripts/release-report/publish.mjs --tarballs release-tarballs --report release-report/release-report.json']],
    ])
  })

  // A no of npm's is a warning while the token is there to go on with, and
  // the release goes out. Once no job reads the token there is nothing to go
  // on with, and a no found out by `npm publish` is a release in part.
  test('lets npm refuse the identity exactly as long as a job reads the token', () => {
    const asks = release.jobs['npm-identity'].steps.find((step) => String(step.run).includes('trust.mjs')).run
    expect(asks.includes('--token-stands-in')).toBe(JSON.stringify(release.jobs.publish).includes('secrets.NPM_TOKEN'))
  })

  // A release passes no secret to the gates, so the coverage upload never
  // runs in one, and its gates are CI's with the release named.
  test('runs the gates with the release named and no secret', () => {
    expect(release.jobs.gates.uses).toBe('./.github/workflows/gates.yml')
    expect(release.jobs.gates.with).toEqual({ release: '${{ needs.tag.outputs.release }}' })
    expect(release.jobs.gates).not.toHaveProperty('secrets')
  })

  // Every check on the content -- the gates, the report, the tarballs, the
  // SBOM, the body -- runs before the first permanent step, and npm, whose
  // versions nothing can delete, comes after signatures and the image. A step
  // with a condition of its own could be skipped and leave its job green.
  test('signs, pushes the image, publishes and makes the release, in that order and after every check', () => {
    const { sign, image, publish, 'github-release': made } = release.jobs
    expect(sign.needs).toEqual(['tag', 'npm-token', 'npm-identity', 'gates', 'check', 'check-sbom'])
    expect(image.needs).toEqual(['tag', 'check', 'check-sbom', 'sign'])
    expect(publish.needs).toEqual(['tag', 'npm-token', 'npm-identity', 'check', 'sign', 'image'])
    expect(made.needs).toEqual(['tag', 'check', 'check-sbom', 'sign', 'publish'])
    const permanent = [sign, image, publish, made]
    expect(permanent.flatMap((job) => job.steps).filter((step) => step.if !== undefined)).toEqual([])
    expect(permanent.map((job) => job.steps.map((step) => step.id).filter((id) => id !== undefined))).toEqual([
      ['downloads-checked', 'cosign', 'sign-sbom', 'sign-report', 'signatures-pinned'],
      ['downloads-checked', 'cosign', 'buildx', 'registry-login', 'image', 'sign-image', 'attest-sbom', 'image-summary'],
      ['npm-publish'],
      ['downloads-checked', 'named', 'github-release'],
    ])
  })

  // The SBOM describes what a consumer installs (0092): the tarballs the
  // install gate ran, installed by npm into a project of their own outside
  // the checkout, with no lifecycle script and the peers left to the host,
  // and cdxgen over that project. The workspace is installed in none of the
  // three jobs, so nothing reads it in place of what ships: read off the
  // workspace, 0.2.0's SBOM named vitest and Playwright and left out tedious
  // and every package it published.
  test('makes the SBOM of the tarballs installed as a consumer installs them, never of the workspace', () => {
    const lines = commands(release.jobs.sbom, 'sbom')
    expect(lines.slice(1)).toEqual([
      'cd "${RUNNER_TEMP}/formancy-data-sbom"',
      expect.stringMatching(/^printf '\{ "name": "formancy-data", /),
      `npm install ${AS_A_CONSUMER}`,
      expect.stringMatching(
        /^npx --yes @cyclonedx\/cdxgen@[\d.]+ --type javascript --required-only --output "\$\{GITHUB_WORKSPACE\}\/release-sbom\/formancy-data-\$\{RELEASE\}-sbom\.cdx\.json" .* \.$/,
      ),
    ])
    for (const id of ['check', 'sbom', 'check-sbom']) {
      const { steps: all } = release.jobs[id]
      expect(all.filter((step) => /\bpnpm\b|corepack/.test(String(step.run)))).toEqual([])
      expect(all.filter(installsWorkspace)).toEqual([])
    }
  })

  // cdxgen could replace anything of the job it runs in: the script that
  // judges its SBOM, npm's lockfile that SBOM is held to, or an output. So it
  // runs in a job that hands on one artefact and no output, and `check-sbom`,
  // a runner of its own, judges that artefact (0211). A step that ran cdxgen,
  // or anything else npx fetches, in another job would bring it all back.
  test('runs cdxgen in a job of its own, on whose word nothing rests', () => {
    const fetching = steps(release).filter(({ step }) => /\bcdxgen\b|\bnpx\b|\b(?:npm|pnpm) (?:exec|dlx|x)\b/.test(String(step.run ?? '')))
    expect(fetching.map(({ job, step }) => `${job}: ${String(step.id)}`)).toEqual(['sbom: sbom'])
    const { sbom } = release.jobs
    expect(sbom.needs).toEqual(['tag', 'check'])
    expect(sbom.outputs).toBeUndefined()
    expect(JSON.stringify(release)).not.toMatch(/needs\.sbom\b|needs\['sbom'\]/)
    expect(
      Object.entries(release.jobs)
        .filter(([, job]) => [job.needs ?? []].flat().includes('sbom'))
        .map(([id]) => id),
    ).toEqual(['check-sbom'])
    expect(sbom.steps.at(-1).with).toMatchObject({ name: 'release-sbom', 'if-no-files-found': 'error' })
  })

  // The SBOM is held to an install of the same tarballs (0092). The lockfile
  // of the install cdxgen read is no use for that: cdxgen could have written
  // it again to agree. So `check-sbom` asks npm for one of its own, by the
  // same command, once the tarballs are held to the pin, and unpacks none of
  // the packages.
  test('holds the SBOM to a lockfile cdxgen never had, before pinning it', () => {
    const job = release.jobs['check-sbom']
    expect(job.needs).toEqual(['tag', 'check', 'sbom'])
    expect(job.outputs).toEqual({ checked: '${{ steps.sbom-checked.outputs.checked }}' })
    expect(job.env).toEqual({
      RELEASE: '${{ needs.tag.outputs.release }}',
      VERSION: '${{ needs.tag.outputs.version }}',
      CHECKED: '${{ needs.check.outputs.checked }}',
    })
    expect(job.steps.map((step) => step.id).filter((id) => id !== undefined)).toEqual(['downloads-checked', 'installed', 'sbom-checked'])
    const JUDGE = 'node scripts/release-report/verify-publish.mjs'
    expect(commands(job, 'downloads-checked')).toEqual([
      `${JUDGE} --stage downloads --report release-report/release-report.json --tarballs release-tarballs --release "\${RELEASE}" --version "\${VERSION}"`,
    ])
    const lines = commands(job, 'installed')
    expect(lines[1]).toBe('cd "${RUNNER_TEMP}/formancy-data-installed"')
    expect(lines.at(-1)).toBe(`npm install --package-lock-only ${AS_A_CONSUMER}`)
    expect(commands(job, 'sbom-checked')).toEqual([
      `${JUDGE} --stage sbom --report release-report/release-report.json --sbom release-sbom --installed "\${RUNNER_TEMP}/formancy-data-installed/package-lock.json"`,
    ])
  })

  // Every job of a run can write to its artefacts, and cdxgen has dependencies
  // nothing locks. So `check` pins the report and the tarballs before cdxgen
  // runs in any job, `check-sbom` pins the SBOM once it is judged, `sign` pins
  // its signatures, and each job after them refuses, before it does anything
  // else, whatever it downloads that is not what was pinned.
  test('pins what check checked before cdxgen runs, and signs, pushes, publishes and attaches nothing else', () => {
    const check = release.jobs.check
    expect(check.needs).toEqual(['tag', 'gates'])
    expect(check.outputs).toEqual({ checked: '${{ steps.report-checked.outputs.checked }}' })
    expect(check.steps.filter((step) => step.run !== undefined).map((step) => step.id)).toEqual(['report-checked'])
    expect(check.steps.find((step) => step.id === 'report-checked').run).toContain('--stage content')
    const { sign, image, publish, 'github-release': made } = release.jobs
    expect(sign.outputs).toEqual({ signatures: '${{ steps.signatures-pinned.outputs.checked }}' })
    expect(commands(sign, 'signatures-pinned')).toEqual(['node scripts/release-report/verify-publish.mjs --stage signatures --signatures release-signatures'])
    for (const job of [sign, image, publish, made]) {
      expect(job.env).toMatchObject({ CHECKED: '${{ needs.check.outputs.checked }}', VERSION: '${{ needs.tag.outputs.version }}' })
      const first = job.steps.findIndex((step) => step.run !== undefined)
      const last = job.steps.findLastIndex((step) => String(step.uses).startsWith('actions/download-artifact'))
      expect(first).toBe(last + 1)
      if (job === publish) continue
      expect(job.steps[first].id).toBe('downloads-checked')
      expect(job.steps[first].run).toContain('--stage downloads')
      expect(job.steps[first].run).toContain('--sbom release-sbom ')
      expect(job.env.CHECKED_SBOM).toBe('${{ needs.check-sbom.outputs.checked }}')
      expect(job.steps[first].run.includes('--signatures release-signatures ')).toBe(job === made)
    }
    expect(made.env.CHECKED_SIGNATURES).toBe('${{ needs.sign.outputs.signatures }}')
    expect(publish.steps.find((step) => step.id === 'npm-publish').run).toContain('scripts/release-report/publish.mjs')
  })

  // Any job of a run can write any of its artefacts, with any file in it, and
  // cdxgen runs in the job that uploads the SBOM. One fetched over the checkout
  // can bring its own verify-publish.mjs, and is then judged by it, in the job
  // that holds the npm token; or a Dockerfile, which no check here reads and
  // the image is built from (formancy.ai-health 0036). So each goes into a
  // directory of its own name, where nothing is run or built from.
  test('fetches no artefact over the checkout whose scripts then judge it', () => {
    const fetched = steps(release).filter(({ step }) => String(step.uses).startsWith('actions/download-artifact'))
    expect(fetched.length).toBeGreaterThan(0)
    expect(fetched.map(({ job, step }) => `${job}: ${String(step.with.path)}`)).toEqual(fetched.map(({ job, step }) => `${job}: ${String(step.with.name)}`))
  })

  // A repository secret is readable by a workflow on any branch a
  // collaborator pushes; one in an environment whose deployment policy
  // admits only `v*` tags is not. The policy is a repository setting no test
  // here can see (REPO-METADATA.md); that the jobs ask for it is held here. npm's
  // trust names the environment too, so a job that signs must not name it.
  test('names the npm environment in the jobs that read the token or show npm an identity, and no other', () => {
    expect(
      Object.entries(release.jobs)
        .filter(([, job]) => job.environment !== undefined)
        .map(([id, job]) => `${id}: ${String(job.environment)}`),
    ).toEqual(['npm-token: npm', 'npm-identity: npm', 'publish: npm'])
  })

  // A file named from a ref is a path a dispatch from `feat/x` gives a `/`;
  // every name comes from the tag job's `release` instead.
  test('names nothing from a ref outside the tag job’s mode step', () => {
    const ref = /GITHUB_REF(?:_NAME)?\b|github\.ref(?:_name)?\b/
    const naming = steps(release)
      .filter(({ job, step }) => !(job === 'tag' && step.id === 'mode'))
      .filter(({ step }) => handed(step).some((value) => ref.test(value)))
      .map(({ job, step }) => `${job}: ${step.id ?? step.name ?? step.uses}`)
    expect(naming).toEqual([])
    expect(Object.values(release.jobs).filter((job) => Object.values(job.env ?? {}).some((value) => ref.test(String(value))))).toEqual([])
  })

  // The release carries the report it was gated by, signed, beside the SBOM;
  // a file missing is a release without it, so a missing match fails.
  test('attaches the report and its signatures to the GitHub release', () => {
    const step = release.jobs['github-release'].steps.find((entry) => entry.id === 'github-release')
    const files = step.with.files
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
    // Named in full: a pattern would take whatever else stood there.
    const name = 'formancy-data-${{ env.RELEASE }}'
    expect(files).toEqual([
      `release-sbom/${name}-sbom.cdx.json`,
      `${name}-release-report.md`,
      `${name}-release-report.json`,
      `release-signatures/${name}-sbom.cdx.json.sigstore`,
      `release-signatures/${name}-release-report.md.sigstore`,
      `release-signatures/${name}-release-report.json.sigstore`,
    ])
    expect(step.with.fail_on_unmatched_files).toBe(true)
    expect(step.with.body_path).toBe('release-report/RELEASE_NOTES.md')
  })

  // The installer's fourth major installs Cosign 3 where its third installed
  // 2, unless it is told which. No pull request signs anything, so a new
  // major of what signs would come with a green update of what installs it,
  // and sign for the first time in a release, with the image pushed (0207).
  test('signs with a Cosign named by its version, and not whichever the installer takes by default', () => {
    const installs = steps(release).filter(({ step }) => String(step.uses).startsWith('sigstore/cosign-installer@'))
    expect(installs.map(({ job, step }) => [job, step.with?.['cosign-release']])).toEqual([
      ['sign', expect.stringMatching(/^v2\.\d+\.\d+$/)],
      ['image', installs[0].step.with['cosign-release']],
    ])
  })
})

describe('gates.yml', () => {
  // The report reads what each environment was tested on from built code
  // (tested-on.mjs's BUILT_INPUTS). A package it reads that the job never
  // built stops the report with "is not built" on every pull request, which
  // is how data-sqlserver's logins first reached it. What a filter builds is
  // derived as turbo derives it: the package, and every workspace package
  // it depends on, since build depends on ^build.
  test('builds every package the report reads built', () => {
    const packages = workspace(repo)
    const dirOf = new Map(packages.map(({ dir, manifest }) => [manifest.name, dir]))
    const dependsOn = new Map(
      packages.map(({ dir, manifest }) => [
        dir,
        Object.keys({ ...manifest.dependencies, ...manifest.devDependencies })
          .filter((name) => dirOf.has(name))
          .map((name) => dirOf.get(name)),
      ]),
    )
    const build = gates.jobs.report.steps.map((step) => String(step.run ?? '')).find((run) => run.startsWith('pnpm exec turbo run build'))
    const filtered = [...String(build).matchAll(/--filter=(\S+)/g)].map((found) => dirOf.get(found[1]))
    const built = new Set()
    const visit = (dir) => {
      if (dir === undefined || built.has(dir)) return
      built.add(dir)
      for (const next of dependsOn.get(dir) ?? []) visit(next)
    }
    filtered.forEach(visit)
    expect(BUILT_INPUTS.filter((dir) => !built.has(dir))).toEqual([])
    expect(filtered).not.toContain(undefined)
  })

  // The lint rules and the format are held by CI alone (0116): a step
  // dropped from verify lets a change that breaks either merge green. After
  // the build and the typecheck, since the type-aware rules read the
  // packages' built declarations, and before the guards, so that a guard
  // that fails does not hide them. A step not found is at -1, so the build
  // is found first: renamed, it would leave every order below holding of
  // nothing.
  test('verify runs the linter and the formatter’s check after the typecheck', () => {
    const verify = gates.jobs.verify.steps
    const at = (command) => verify.findIndex((step) => step.run === command)
    const typecheck = at('pnpm typecheck')
    expect(at('pnpm build'), 'pnpm build').toBeGreaterThanOrEqual(0)
    expect(typecheck).toBeGreaterThan(at('pnpm build'))
    for (const command of ['pnpm lint', 'pnpm format:check']) {
      expect(at(command), command).toBeGreaterThan(typecheck)
      expect(at(command), command).toBeLessThan(at('pnpm test:repo'))
    }
  })

  // A job whose results the report never waits for is a job whose failure
  // it cannot see; one that is cancelled must still leave the report to run.
  test('ends in a report that waits for every other job and runs unless cancelled', () => {
    expect([...gates.jobs.report.needs].sort()).toEqual(gateJobs(gates).sort())
    expect(gates.jobs.report.if).toContain('!cancelled()')
    expect(gates.on.workflow_call.inputs.release).toMatchObject({ type: 'string', default: '' })
    expect(gates.on.workflow_call.secrets).toEqual({ CODECOV_TOKEN: { required: false } })
    expect(gates.permissions).toEqual({ contents: 'read' })
  })

  // A job that collects nothing, or uploads under a name the report cannot
  // match, leaves the report reading nothing for it; and a red job must
  // still say what it found.
  test('has every job collect what it found and upload it under the key collect gives', () => {
    for (const id of gateJobs(gates)) {
      const jobSteps = gates.jobs[id].steps
      const collect = collectStep(gates.jobs[id])
      expect(collect?.run, id).toMatch(new RegExp(`^node scripts/release-report/collect\\.mjs --job ${id}\\b`))
      expect(collect.if, id).toContain('!cancelled()')
      const upload = jobSteps[jobSteps.indexOf(collect) + 1]
      expect(upload.uses, id).toMatch(/^actions\/upload-artifact@/)
      expect(upload.if, id).toContain('!cancelled()')
      expect(upload.with, id).toEqual({
        name: 'release-results-${{ steps.collect.outputs.key }}',
        path: 'release-results/',
        'if-no-files-found': 'error',
        overwrite: true,
      })
    }
  })

  // Every artefact the report expects is derived from this file; the matrix
  // jobs give one per package, one per image leg, one per browser and one
  // per Compose. No two share a key: the uploads overwrite, so that a job run
  // again replaces its own earlier attempt, and a key two jobs wrote would
  // leave only one of them -- which, for the browser legs, is one browser's
  // results reported as another's, and for the image legs one image's.
  test('gives the report one key per job, package, image leg, browser and Compose, and no key twice', () => {
    const expected = expectedKeys(gates, namedPackages())
    const keys = expected.map((entry) => entry.key)
    expect(new Set(keys).size).toBe(keys.length)
    expect(keys).toEqual(
      expect.arrayContaining([
        'verify',
        'browser-chromium',
        'browser-firefox',
        'browser-webkit',
        'pictures',
        'install',
        'container',
        'getting-started-runner',
        'getting-started-2.20.3',
        'live-demo',
      ]),
    )
    expect(keys).not.toContain('browser')
    const of = (job) => expected.filter((entry) => entry.job === job).map((entry) => entry.key)
    // A package run whole leaves one key; one in shards a key per shard and
    // none of its own, which no job would leave (0164).
    const shards = (name) =>
      testMatrix(gates)
        .filter((leg) => leg.package === name && leg.shard !== null)
        .map((leg) => leg.shard.replace('/', 'of'))
    expect(of('test').sort()).toEqual(
      namedPackages()
        .flatMap((entry) => (shards(entry.name).length === 0 ? [`test-${entry.id}`] : shards(entry.name).map((shard) => `test-${entry.id}-${shard}`)))
        .sort(),
    )
    expect(of('test')).toEqual(expect.arrayContaining(['test-app-host-1of2', 'test-app-host-2of2']))
    expect(of('test')).not.toContain('test-app-host')
    // Each leg's key names its package and its image, so the report expects
    // every pair the job lists and no two legs share one.
    expect(of('test-images')).toEqual(
      expect.arrayContaining(['test-images-data-fixtures-postgres-16-alpine', 'test-images-data-sqlserver-mcr.microsoft.com-mssql-server-2019-latest']),
    )
    expect(of('test-images')).toHaveLength(imageMatrix(gates).length)
  })

  // A job keyed by a package and an image runs the pairs it lists; read as a
  // cross of two lists, or with a pair missing a value, the report would
  // expect artefacts no leg leaves, or miss one a leg does.
  test('reads a job keyed by two values as its include pairs, and refuses any other matrix', () => {
    const leg = (matrix) => ({
      jobs: {
        legs: {
          strategy: { matrix },
          steps: [
            {
              id: 'collect',
              run: 'node scripts/release-report/collect.mjs --job legs --package "$PACKAGE" --variant "$IMAGE"',
              env: { PACKAGE: '${{ matrix.package }}', IMAGE: '${{ matrix.image }}' },
            },
          ],
        },
      },
    })
    const named = namedPackages()
    expect(expectedKeys(leg({ include: [{ package: '@formancy/data-postgres', image: 'postgres:16-alpine' }] }), named)).toEqual([
      { key: 'legs-data-postgres-postgres-16-alpine', job: 'legs' },
    ])
    expect(() =>
      expectedKeys(leg({ package: ['@formancy/data-postgres'], include: [{ package: '@formancy/data-postgres', image: 'postgres:16-alpine' }] }), named),
    ).toThrow(/its matrix lists package beside include/)
    expect(() => expectedKeys(leg({ include: [{ package: '@formancy/data-postgres' }] }), named)).toThrow(/include entry 1 gives no image/)
  })

  // A job keyed by a package and a shard runs its list whole and each
  // include entry as a shard (0164). GitHub adds an include entry to the
  // listed leg it matches, and the next entry's shard replaces the first's
  // there: a sharded package also on the list would run one shard alone,
  // with the report expecting the other. A key crossed beside the list
  // would run every package once per value, under one key.
  test('reads a job keyed by a package and a shard as its list whole and its include entries, and refuses a shard of a listed package', () => {
    const job = (matrix, run = '--package "$PACKAGE" --shard "$SHARD"') => ({
      jobs: {
        test: {
          strategy: { matrix },
          steps: [
            {
              id: 'collect',
              run: `node scripts/release-report/collect.mjs --job test ${run}`,
              env: { PACKAGE: '${{ matrix.package }}', SHARD: '${{ matrix.shard }}', IMAGE: '${{ matrix.image }}' },
            },
          ],
        },
      },
    })
    const named = namedPackages()
    const host = (shard) => ({ package: '@formancy/data-host', shard })
    expect(expectedKeys(job({ package: ['@formancy/data-core'], include: [host('1/2'), host('2/2')] }), named)).toEqual([
      { key: 'test-data-core', job: 'test' },
      { key: 'test-app-host-1of2', job: 'test' },
      { key: 'test-app-host-2of2', job: 'test' },
    ])
    expect(() => expectedKeys(job({ package: ['@formancy/data-host'], include: [host('1/2'), host('2/2')] }), named)).toThrow(
      /include entry 1 gives @formancy\/data-host a shard, and its package list names it too/,
    )
    expect(() => expectedKeys(job({ package: ['@formancy/data-core'], include: [{ package: '@formancy/data-host' }] }), named)).toThrow(
      /include entry 1 gives no shard/,
    )
    expect(() => expectedKeys(job({ package: ['@formancy/data-core'], node: ['22', '24'], include: [] }), named)).toThrow(/lists node beside package/)
    expect(() => expectedKeys(job({ package: ['@formancy/data-core'], include: [host('3/2')] }), named)).toThrow(/--shard 3\/2 is not <index>\/<count>/)
    expect(() => expectedKeys(job({ package: ['@formancy/data-core'], include: [host('1/1')] }), named)).toThrow(/--shard 1\/1 is not <index>\/<count>/)
    expect(() => expectedKeys(job({ include: [host('1/2')] }, '--package "$PACKAGE" --variant "$IMAGE" --shard "$SHARD"'), named)).toThrow(
      /needs --package and no --variant/,
    )
  })

  // A shard runs what vitest chooses from the files its suite resolves; the
  // report holds the shards to that list, which the leg writes before its
  // run, through the same config and with nothing started (0164). Without
  // it, a file no shard ran is a file the report never heard of.
  test('lists the files a sharded suite shares out in each shard’s leg, before it runs, and in no other', () => {
    const steps = gates.jobs.test.steps
    const list = steps.findIndex((step) => String(step.run).includes('vitest list'))
    const run = steps.findIndex((step) => String(step.run).includes('turbo run test:coverage'))
    expect(steps[list]).toMatchObject({
      if: 'matrix.shard',
      run: 'pnpm --filter "$PACKAGE" exec vitest list --filesOnly --json=test-results/files.json',
      env: { PACKAGE: '${{ matrix.package }}' },
    })
    expect(list).toBeGreaterThan(steps.findIndex((step) => step.run === 'pnpm install --frozen-lockfile'))
    expect(list).toBeLessThan(run)
    expect(collectStep(gates.jobs.test).run).toBe('node scripts/release-report/collect.mjs --job test --package "$PACKAGE" --shard "$SHARD"')
  })

  // The image legs are the test job's command on another image (0067): a
  // leg without --force could replay the default's cached run under its
  // image's name, and one without FORMANCY_IMAGES runs the default. Given no
  // SHARD, it runs its suite whole (0164). Coverage is the default leg's to
  // upload: an image leg covers the same lines, and Codecov merges by commit.
  test('runs each image leg as the test job runs its package, on the leg’s image, uploading no coverage', () => {
    const job = gates.jobs['test-images']
    const run = job.steps.find((step) => String(step.run).includes('turbo run test:coverage'))
    expect(run.run).toBe(gates.jobs.test.steps.find((step) => String(step.run).includes('turbo run test:coverage')).run)
    expect(run.env).toEqual({ PACKAGE: '${{ matrix.package }}', FORMANCY_IMAGES: '${{ matrix.image }}' })
    expect(job.steps.filter((step) => String(step.uses).startsWith('codecov/'))).toEqual([])
    expect(collectStep(job).run).toBe('node scripts/release-report/collect.mjs --job test-images --package "$PACKAGE" --variant "$IMAGE"')
    expect(collectStep(job).env).toEqual({ PACKAGE: '${{ matrix.package }}', IMAGE: '${{ matrix.image }}' })
    expect(job.strategy['fail-fast']).toBe(false)
  })

  // Which jobs run on the images' Node is read from what each keeps, never
  // from its name: a job that keeps a package's suite is one (0190), so a new
  // job of suites is held to that Node, and a job keyed by a variant alone,
  // a browser's leg, is not (watched failing with no such reader; and with
  // the reader taking --variant for --package: browser named).
  test('names as its suites’ jobs those that keep a package’s suite: the test job and its image legs', () => {
    expect(suiteJobs(gates)).toEqual(['test', 'test-images'])
    const collect = (run) => ({ steps: [{ id: 'collect', run, env: { X: '${{ matrix.x }}' } }] })
    const workflow = {
      jobs: {
        suites: collect('node scripts/release-report/collect.mjs --job suites --package "$X"'),
        legs: collect('node scripts/release-report/collect.mjs --job legs --variant "$X"'),
        plain: collect('node scripts/release-report/collect.mjs --job plain'),
        report: { steps: [] },
      },
    }
    expect(suiteJobs(workflow)).toEqual(['suites'])
  })

  // The README's pictures are one look, Chromium's (0038): their check runs
  // in a job of its own, which the report waits for and expects a results
  // key from, never as a step of one browser's leg that a rename could skip,
  // and never in the gates, which run in every browser (0058).
  test('checks every app’s pictures in the pictures job, in Chromium, and in no browser leg', () => {
    const apps = ['examples', 'host', 'studio'].map((app) => JSON.parse(readFileSync(join(repo, 'apps', app, 'package.json'), 'utf8')))
    for (const manifest of apps) {
      expect(manifest.scripts['test:pictures'], manifest.name).toBe('node scripts/pictures.mjs --check')
      expect(manifest.scripts['test:browser'], manifest.name).not.toContain('pictures')
    }
    const runs = (id) => gates.jobs[id].steps.map((step) => step.run).filter(Boolean)
    expect(runs('pictures')).toContain('pnpm test:pictures')
    expect(runs('pictures')).toContain('pnpm --filter @formancy/data-examples exec playwright install chromium')
    expect(runs('browser').filter((run) => run.includes('pictures'))).toEqual([])
    expect(gates.jobs.report.needs).toContain('pictures')
  })

  // The live demo's gate (0070) builds its image and drives its page in
  // Chromium against it: a job of its own, in the report's needs, so an
  // image that no longer builds fails CI before Workers Builds deploys it
  // from main, where the deploy is not transactional.
  test('runs the live demo’s gate in a job of its own, with Chromium from the host app, and the report waits for it', () => {
    const manifest = JSON.parse(readFileSync(join(repo, 'package.json'), 'utf8'))
    expect(manifest.scripts['test:live-demo']).toBe('node scripts/live-demo-gate.mjs')
    const runs = gates.jobs['live-demo'].steps.map((step) => step.run).filter(Boolean)
    expect(runs).toContain('pnpm --filter @formancy/data-host exec playwright install chromium')
    expect(runs).toContain('pnpm test:live-demo')
    expect(runs.indexOf('pnpm test:live-demo')).toBeGreaterThan(runs.findIndex((run) => run.startsWith('pnpm exec turbo run build')))
    expect(gates.jobs['live-demo']['timeout-minutes']).toBeGreaterThan(0)
    expect(gates.jobs.report.needs).toContain('live-demo')
  })

  // WebKit's networking, EGL and fallback fonts are the runner image's: a
  // label that moved would move 0058's facts under the WebKit leg with no
  // change in the repository, and the pictures' fonts with them.
  test('runs the browser legs and the pictures on a pinned image, and installs system libraries for WebKit alone', () => {
    expect(gates.jobs.browser['runs-on']).toBe('ubuntu-24.04')
    expect(gates.jobs.pictures['runs-on']).toBe('ubuntu-24.04')
    const deps = gates.jobs.browser.steps.filter((step) => String(step.run).includes('install-deps') || String(step.run).includes('--with-deps'))
    expect(deps.map((step) => ({ if: step.if, run: step.run }))).toEqual([
      { if: "matrix.browser == 'webkit'", run: 'pnpm --filter @formancy/data-examples exec playwright install-deps webkit' },
    ])
  })

  // The runner's Ubuntu mirror has crawled for whole runs -- ten packages in
  // twelve minutes on 2026-10-26 -- and no time limit fixes a download that
  // never ends. The packages apt fetched are kept, and put where apt looks
  // before it downloads: it takes one only when its checksum is the index's,
  // so the versions installed, which 0058's facts rest on, are the ones a
  // download would have brought. Never in a release, which restores no cache.
  test("keeps WebKit's system packages between runs, seeded before apt and saved after it, never in a release", () => {
    const browser = gates.jobs.browser.steps
    const at = (predicate) => browser.findIndex(predicate)
    const install = at((step) => String(step.run).includes('install-deps webkit'))
    const restore = at((step) => String(step.uses).startsWith('actions/cache/restore@'))
    // What each step does to apt's archive: copies into it, or reads from it.
    const seed = at((step) => String(step.run).includes('cp -t /var/cache/apt/archives'))
    const keep = at((step) => String(step.run).includes('find /var/cache/apt/archives'))
    const save = at((step) => String(step.uses).startsWith('actions/cache/save@'))
    expect({ restore: restore >= 0, seed: seed >= 0, keep: keep >= 0, save: save >= 0 }).toEqual({ restore: true, seed: true, keep: true, save: true })
    expect([restore, seed, install, keep, save]).toEqual([...[restore, seed, install, keep, save]].sort((a, b) => a - b))
    for (const index of [restore, seed, keep, save]) {
      expect(browser[index].if, browser[index].name).toContain("matrix.browser == 'webkit'")
      expect(browser[index].if, browser[index].name).toContain("inputs.release == ''")
    }
    expect(browser[restore].with.path).toBe(browser[save].with.path)
  })

  // Without --force a suite's results could be a cached replay of another
  // commit's; without --summarize the report has no wall time for it. A
  // shard's leg without --shard would run the whole suite under the shard's
  // name, and the report would find every file in both (0164); one with it
  // before turbo's `--` would be turbo's to refuse.
  test('runs each package fresh, with its own timing, the package and its shard from the environment', () => {
    const run = gates.jobs.test.steps.find((step) => String(step.run).includes('turbo run test:coverage'))
    expect(run.run).toBe('pnpm exec turbo run test:coverage --filter="$PACKAGE" --force --summarize ${SHARD:+-- --shard="$SHARD"}')
    expect(run.env).toEqual({ PACKAGE: '${{ matrix.package }}', SHARD: '${{ matrix.shard }}' })
  })

  // An expression inside a script is text a matrix value or a tag name can
  // write shell into; through `env` it is only ever a value.
  test('puts no expression inside a script, here or in the release', () => {
    for (const workflow of [gates, release]) {
      expect(
        steps(workflow)
          .filter(({ step }) => String(step.run ?? '').includes('${{'))
          .map(({ job, step }) => `${job}: ${step.name ?? step.run}`),
      ).toEqual([])
    }
  })

  // The release holds an npm token and an identity that signs, and a tag is a
  // pointer whoever owns the action can move, GitHub's own among them
  // (0226). Read off the text, since a comment is no part of the workflow:
  // each hash says which tag it was. Watched failing with actions/checkout
  // by its tag, and with a hash that said no tag.
  test('pins every action of the release to a commit, and says its tag', () => {
    const used = readFileSync(join(repo, '.github/workflows/release.yml'), 'utf8')
      .split('\n')
      .map((line) => /^\s*(?:- )?uses: (.*)$/.exec(line)?.[1])
      .filter((uses) => uses !== undefined && !uses.startsWith('./'))
    expect(used.length).toBeGreaterThan(0)
    expect(used.filter((uses) => !/^[\w-]+\/[\w./-]+@[0-9a-f]{40} # v\d[\w.]*$/.test(uses))).toEqual([])
  })

  // A checkout leaves the job's token in .git/config unless it is told not
  // to, where every later step of the job can read it, a dependency's code
  // among them (0226). Watched failing with one checkout of gates.yml left
  // as it was.
  test('leaves no token behind a checkout, in any workflow', () => {
    const workflows = readdirSync(join(repo, '.github/workflows')).filter((file) => file.endsWith('.yml'))
    expect(workflows).toContain('release.yml')
    const kept = workflows.flatMap((file) =>
      steps(readWorkflow(undefined, `.github/workflows/${file}`))
        .filter(({ step }) => String(step.uses).startsWith('actions/checkout@') && step.with?.['persist-credentials'] !== false)
        .map(({ job }) => `${file}: ${job}`),
    )
    expect(kept).toEqual([])
  })

  // A tag is a pointer whoever owns the action can move, GitHub's own among
  // them. CI, the security workflow and the CLA check run on every pull
  // request, so they are held as the release is (0259). Read off the text,
  // since a comment is no part of the workflow: each hash says which tag it
  // was. Watched failing with actions/checkout by its tag in gates.yml.
  test('pins every action of CI, the gates, the security workflow, the CLA check and the release to a commit, and says its tag', () => {
    for (const file of ['ci.yml', 'gates.yml', 'security.yml', 'cla.yml', 'release.yml']) {
      const used = readFileSync(join(repo, `.github/workflows/${file}`), 'utf8')
        .split('\n')
        .map((line) => /^\s*(?:- )?uses: (.*)$/.exec(line)?.[1])
        .filter((uses) => uses !== undefined && !uses.startsWith('./'))
      expect(used.length, file).toBeGreaterThan(file === 'ci.yml' ? -1 : 0)
      expect(
        used.filter((uses) => !/^[\w-]+\/[\w./-]+@[0-9a-f]{40} # v\d[\w.]*$/.test(uses)),
        file,
      ).toEqual([])
    }
  })

  // A tag's run may restore a cache a main-branch run saved, and a cache is
  // what any code that ran in that job left in the store: a dependency the
  // tests execute could reach the dist/ npm receives through it. CI keeps
  // its caches; a release or a rehearsal installs from the registry against
  // the lockfile, as the release did before these gates were shared. The
  // condition is that check alone, or that check first and more after it,
  // joined by && only: an || anywhere could let a release through.
  test('restores no cache in a release or a rehearsal', () => {
    const caches = steps(gates).filter(({ step }) => String(step.uses).startsWith('actions/cache'))
    expect(caches.length).toBeGreaterThan(0)
    const guarded = (condition) =>
      condition === "inputs.release == ''" || (typeof condition === 'string' && condition.startsWith("inputs.release == '' && ") && !condition.includes('||'))
    expect(caches.filter(({ step }) => !guarded(step.if)).map(({ job, step }) => `${job}: ${step.name ?? step.with?.path}`)).toEqual([])
    expect(
      steps(release)
        .filter(({ step }) => String(step.uses).startsWith('actions/cache'))
        .map(({ job }) => job),
    ).toEqual([])
  })

  // Merged, two jobs that wrote one key would overwrite each other before
  // the report could see there were two.
  test('downloads every job’s results into a directory of its own', () => {
    const download = gates.jobs.report.steps.find((step) => String(step.uses).startsWith('actions/download-artifact'))
    expect(download.with).toEqual({ pattern: 'release-results-*', path: 'release-results' })
  })

  // The tarballs a release publishes are the ones this job installed and ran.
  test('keeps the tarballs the install gate packed, installed and ran', () => {
    const install = gates.jobs.install.steps
    expect(install.map((step) => step.run).filter(Boolean)).toContain('node scripts/install-test.mjs --keep-tarballs release-tarballs')
    expect(install.find((step) => step.with?.name === 'release-tarballs')?.with).toEqual({
      name: 'release-tarballs',
      path: 'release-tarballs/',
      'if-no-files-found': 'error',
      overwrite: true,
    })
  })
})
