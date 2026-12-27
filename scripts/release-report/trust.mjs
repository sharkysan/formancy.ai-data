// Whether npm takes this run's identity for every package it would publish,
// and what npm says where it does not, before anything is signed (0230, as
// formancy.ai-health 0035):
//
//   node scripts/release-report/trust.mjs [--token-stands-in]
//
// in a job with `id-token: write` that names the `npm` environment, which is
// what each package on npm is set to trust. For each published package it
// asks GitHub for an identity addressed to npm and npm to exchange it for a
// credential, as `npm publish` does, and drops the credential unused.
//
// Asked here because `npm publish` does not say. Where npm refuses the
// exchange, npm 11 notes it at a level the log leaves out and goes on with
// whatever token it finds, or stops with ENEEDAUTH, "you need to be logged
// in"; and it finds out one package at a time, after the packages before it
// are published for good.
//
// With --token-stands-in a refusal is a warning and the exit is 0: the publish
// job still holds a token to go on with. Without it a refusal is an error.
//
// What a yes does not say: that npm lets this workflow publish directly, and
// not only stage, which npm decides at the publish.
//
// Node's built-ins alone: the job installs nothing.

import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { publishedPackages } from './collect.mjs'

const NPM = 'registry.npmjs.org'

/** A request with a credential, as `{ status, body }`: `body` undefined where the answer is not JSON. */
async function request(ask, url, method, credential) {
  const response = await ask(url, {
    method,
    headers: { accept: 'application/json', authorization: `Bearer ${credential}` },
    signal: AbortSignal.timeout(30_000),
  })
  const body = await response.json().catch(() => undefined)
  return { status: response.status, body }
}

/** Why npm does not take this job's identity for the package `name`, or undefined where it does. */
async function refusal(name, env, ask) {
  const { ACTIONS_ID_TOKEN_REQUEST_URL: address, ACTIONS_ID_TOKEN_REQUEST_TOKEN: credential } = env
  if (!address || !credential) return 'this job may ask GitHub for no identity, which takes id-token: write'
  const url = new URL(address)
  url.searchParams.append('audience', `npm:${NPM}`)
  const identity = await request(ask, url, 'GET', credential)
  if (typeof identity.body?.value !== 'string') return `GitHub gave this job no identity, answering ${String(identity.status)}`
  const exchange = await request(ask, `https://${NPM}/-/npm/v1/oidc/token/exchange/package/${name.replaceAll('/', '%2f')}`, 'POST', identity.body.value)
  if (typeof exchange.body?.token === 'string' && exchange.status < 300) return undefined
  // npm's own words, and on one line: a line of its own could be a command to the runner.
  const said = String(exchange.body?.message ?? 'with no reason given').replace(/\s+/g, ' ')
  return `npm answered ${String(exchange.status)}, ${said}`
}

/** For each of `names` npm does not take this job's identity for, the name and why. No credential is in it. */
export async function refusals(names, env, ask = fetch) {
  const found = []
  for (const name of names) {
    // The error's kind and never its message: Node quotes a header it will not send, credential and all.
    const why = await refusal(name, env, ask).catch((error) => `no answer, ${String(error.cause?.code ?? error.name)}`)
    if (why !== undefined) found.push(`${name}: ${why}`)
  }
  return found
}

if (process.argv[1]?.replaceAll('\\', '/').endsWith('scripts/release-report/trust.mjs')) {
  const names = publishedPackages(join(dirname(fileURLToPath(import.meta.url)), '..', '..')).map(({ name }) => name)
  if (names.length === 0) throw new Error('trust.mjs found no published package under packages/, so it asked npm nothing')
  const standsIn = process.argv.includes('--token-stands-in')
  const found = await refusals(names, process.env)
  for (const problem of found) console.log(`::${standsIn ? 'warning' : 'error'}::${problem}`)
  if (found.length > 0) {
    console.log(
      `npm does not take this run's identity for ${String(found.length)} of ${String(names.length)} packages${standsIn ? ', which are published with the token' : ''}. RELEASING.md, "npm's trust", says how to set it, and that npm drops a trust unused for two days.`,
    )
    if (!standsIn) process.exitCode = 1
  } else console.log(`npm takes this run's identity for ${names.join(', ')}`)
}
